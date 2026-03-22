"""Payment gateway API endpoints for M-Pesa, Card, PayPal, and Bank Transfer."""
import uuid
import json
import hmac
import hashlib
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.core.config import settings
from app.core.database import get_db
from app.api.deps import get_current_user, get_current_staff, require_role
from app.models.user import User, UserRole, ActivityLog
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType
from app.models.payment import PaymentTransaction, PaymentMethod
from app.services.payment_service import PaymentService, PaymentGateway, PaymentRequest

router = APIRouter(prefix="/payments", tags=["payments"])


# --- Webhook signature verification ---
def _verify_webhook_signature(body: bytes, signature: str) -> bool:
    """Verify HMAC-SHA256 webhook signature using the app SECRET_KEY.

    In production, replace SECRET_KEY with the real gateway-specific webhook
    secret (e.g. STRIPE_WEBHOOK_SECRET for Stripe, a Safaricom-issued secret
    for M-Pesa, etc.).  The signature is expected to be the hex digest of
    HMAC-SHA256(secret, raw_request_body).
    """
    if not signature:
        return False
    key = settings.SECRET_KEY.encode()
    expected = hmac.new(key, body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


# --- Schemas ---
class MpesaStkPushRequest(BaseModel):
    phone_number: str
    amount: float = Field(gt=0, le=500_000)

class CardChargeRequest(BaseModel):
    amount: float = Field(gt=0, le=500_000)
    card_token: Optional[str] = None
    card_number: Optional[str] = None
    card_expiry: Optional[str] = None
    card_cvv: Optional[str] = None
    card_holder: Optional[str] = None
    save_card: bool = False

class PayPalCreateOrderRequest(BaseModel):
    amount: float = Field(gt=0, le=500_000)

class BankInitiateRequest(BaseModel):
    amount: float = Field(gt=0, le=5_000_000)

class AdminInitiateRequest(BaseModel):
    user_id: str
    amount: float = Field(gt=0)
    gateway: str
    reason: str

class AdminRefundRequest(BaseModel):
    transaction_id: str
    amount: float = Field(gt=0)
    reason: str

class AdminAdjustRequest(BaseModel):
    user_id: str
    amount: float  # Can be negative for deductions
    reason: str

class SavePaymentMethodRequest(BaseModel):
    method_type: str
    label: str
    details: dict


# --- Helper ---
async def _credit_wallet(db: AsyncSession, user_id, amount: float, reference: str, description: str, payment_method: str):
    stmt = select(Wallet).where(Wallet.user_id == user_id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()
    if not wallet:
        wallet = Wallet(user_id=user_id, balance=0, currency="KES")
        db.add(wallet)
        await db.flush()
    wallet.balance += amount
    wallet.total_deposited += amount
    txn = WalletTransaction(
        wallet_id=wallet.id, type=WalletTransactionType.TOP_UP, amount=amount,
        balance_after=wallet.balance, description=description,
        reference=reference,
    )
    db.add(txn)
    return wallet


async def _record_payment_txn(db: AsyncSession, user_id, result, txn_type="top_up", description="", initiated_by=None):
    txn = PaymentTransaction(
        user_id=user_id,
        reference=result.reference,
        gateway=result.gateway.value,
        gateway_reference=result.gateway_reference,
        transaction_type=txn_type,
        amount=result.amount,
        fee=result.fee,
        net_amount=result.net_amount,
        currency=result.currency,
        status=result.status.value,
        description=description,
        initiated_by=initiated_by,
        completed_at=datetime.now(timezone.utc) if result.status.value == "completed" else None,
    )
    db.add(txn)
    return txn


# --- M-Pesa ---
@router.post("/mpesa/stk-push")
async def mpesa_stk_push(
    request: MpesaStkPushRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = PaymentService(db)
    result = await svc.initiate_payment(PaymentRequest(
        user_id=str(current_user.id), amount=request.amount, gateway=PaymentGateway.MPESA,
        phone_number=request.phone_number, description=f"M-Pesa top-up",
    ))
    if result.success:
        await _credit_wallet(db, current_user.id, result.net_amount, result.reference, f"M-Pesa top-up", "mpesa")
    await _record_payment_txn(db, current_user.id, result, "top_up", f"M-Pesa top-up via {request.phone_number}")
    await db.commit()
    return result.model_dump()


@router.post("/mpesa/callback")
async def mpesa_callback(request: Request):
    """M-Pesa callback webhook.

    In DEBUG mode unsigned requests are accepted for local development.
    In production the caller (Safaricom gateway) must supply a valid
    X-Webhook-Signature header (HMAC-SHA256 of the raw body keyed with
    SECRET_KEY, or the real gateway-specific secret once configured).
    """
    body = await request.body()
    signature = request.headers.get("X-Webhook-Signature", "")
    if not settings.DEBUG and not _verify_webhook_signature(body, signature):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")
    return {"ResultCode": 0, "ResultDesc": "Success"}


@router.get("/mpesa/status/{checkout_id}")
async def mpesa_status(checkout_id: str, db: AsyncSession = Depends(get_db)):
    svc = PaymentService(db)
    return await svc.verify_payment(checkout_id)


# --- Card ---
@router.post("/card/charge")
async def card_charge(
    request: CardChargeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    gateway = PaymentGateway.VISA
    if request.card_number and request.card_number.startswith("5"):
        gateway = PaymentGateway.MASTERCARD

    svc = PaymentService(db)
    result = await svc.initiate_payment(PaymentRequest(
        user_id=str(current_user.id), amount=request.amount, gateway=gateway,
        card_number=request.card_number, card_token=request.card_token,
        card_expiry=request.card_expiry, card_cvv=request.card_cvv,
        card_holder=request.card_holder, save_method=request.save_card,
        description="Card payment",
    ))
    if result.success and result.status.value == "completed":
        await _credit_wallet(db, current_user.id, result.net_amount, result.reference, f"Card top-up", "card")
    await _record_payment_txn(db, current_user.id, result, "top_up", "Card payment")

    if request.save_card and request.card_number:
        last4 = request.card_number[-4:]
        brand = "visa" if request.card_number.startswith("4") else "mastercard"
        pm = PaymentMethod(
            user_id=current_user.id, method_type=brand,
            label=f"{brand.title()} ending {last4}",
            details_json=json.dumps({"last4": last4, "brand": brand, "exp": request.card_expiry}),
        )
        db.add(pm)

    await db.commit()
    return result.model_dump()


@router.post("/card/tokenize")
async def card_tokenize(
    request: SavePaymentMethodRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    pm = PaymentMethod(
        user_id=current_user.id, method_type=request.method_type,
        label=request.label, details_json=json.dumps(request.details),
    )
    db.add(pm)
    await db.flush()
    await db.commit()
    return {"id": str(pm.id), "label": pm.label, "method_type": pm.method_type}


@router.get("/card/saved")
async def card_saved(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(PaymentMethod).where(
        PaymentMethod.user_id == current_user.id,
        PaymentMethod.method_type.in_(["visa", "mastercard", "amex"]),
        PaymentMethod.is_active == True,
    )
    result = await db.execute(stmt)
    cards = result.scalars().all()
    return [{"id": str(c.id), "label": c.label, "method_type": c.method_type, "is_default": c.is_default} for c in cards]


@router.delete("/card/{token_id}")
async def card_delete(token_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(PaymentMethod).where(PaymentMethod.id == uuid.UUID(token_id), PaymentMethod.user_id == current_user.id)
    result = await db.execute(stmt)
    pm = result.scalars().first()
    if not pm:
        raise HTTPException(status_code=404, detail="Card not found")
    pm.is_active = False
    await db.commit()
    return {"message": "Card removed"}


# --- PayPal ---
@router.post("/paypal/create-order")
async def paypal_create_order(
    request: PayPalCreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = PaymentService(db)
    result = await svc.initiate_payment(PaymentRequest(
        user_id=str(current_user.id), amount=request.amount, gateway=PaymentGateway.PAYPAL,
        description="PayPal top-up",
    ))
    if result.success:
        await _credit_wallet(db, current_user.id, result.net_amount, result.reference, "PayPal top-up", "paypal")
    await _record_payment_txn(db, current_user.id, result, "top_up", "PayPal top-up")
    await db.commit()
    return result.model_dump()


@router.post("/paypal/capture")
async def paypal_capture(request: Request, order_id: str = "", db: AsyncSession = Depends(get_db)):
    """PayPal capture webhook.

    In DEBUG mode unsigned requests are accepted for local development.
    In production the PayPal gateway must supply a valid
    X-Webhook-Signature header (HMAC-SHA256 of the raw body keyed with
    SECRET_KEY, or the real PayPal webhook ID once configured).
    """
    body = await request.body()
    signature = request.headers.get("X-Webhook-Signature", "")
    if not settings.DEBUG and not _verify_webhook_signature(body, signature):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")
    return {"status": "completed", "order_id": order_id}


@router.get("/paypal/status/{order_id}")
async def paypal_status(order_id: str, db: AsyncSession = Depends(get_db)):
    svc = PaymentService(db)
    return await svc.verify_payment(order_id)


# --- PesaLink ---
class PesaLinkRequest(BaseModel):
    amount: float = Field(gt=0, le=999_999)
    account_number: str
    bank_code: str = ""


@router.post("/pesalink/initiate")
async def pesalink_initiate(
    request: PesaLinkRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = PaymentService(db)
    result = await svc.initiate_payment(PaymentRequest(
        user_id=str(current_user.id), amount=request.amount, gateway=PaymentGateway.PESALINK,
        phone_number=request.account_number,
        description="PesaLink transfer",
        metadata={"account_number": request.account_number, "bank_code": request.bank_code},
    ))
    if result.success and result.status.value == "completed":
        await _credit_wallet(db, current_user.id, result.net_amount, result.reference, "PesaLink transfer", "pesalink")
    await _record_payment_txn(db, current_user.id, result, "top_up", f"PesaLink transfer from {request.account_number}")
    await db.commit()
    return result.model_dump()


@router.get("/pesalink/status/{reference}")
async def pesalink_status(reference: str, db: AsyncSession = Depends(get_db)):
    svc = PaymentService(db)
    return await svc.verify_payment(reference)


# --- Bank Transfer ---
@router.post("/bank/initiate")
async def bank_initiate(
    request: BankInitiateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = PaymentService(db)
    result = await svc.initiate_payment(PaymentRequest(
        user_id=str(current_user.id), amount=request.amount, gateway=PaymentGateway.BANK_TRANSFER,
        description="Bank transfer top-up",
    ))
    await _record_payment_txn(db, current_user.id, result, "top_up", "Bank transfer (pending)")
    await db.commit()
    return result.model_dump()


@router.post("/bank/confirm")
async def bank_confirm(
    reference: str,
    current_user: User = Depends(get_current_staff),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(PaymentTransaction).where(PaymentTransaction.reference == reference)
    result = await db.execute(stmt)
    txn = result.scalars().first()
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if txn.status == "completed":
        raise HTTPException(status_code=409, detail="Transaction already confirmed")
    txn.status = "completed"
    txn.completed_at = datetime.now(timezone.utc)
    await _credit_wallet(db, txn.user_id, txn.net_amount, txn.reference, "Bank transfer confirmed", "bank_transfer")
    await db.commit()
    return {"message": "Bank transfer confirmed", "reference": reference}


# --- Payment Methods ---
@router.get("/methods")
async def list_payment_methods(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(PaymentMethod).where(PaymentMethod.user_id == current_user.id, PaymentMethod.is_active == True)
    result = await db.execute(stmt)
    methods = result.scalars().all()
    return [{"id": str(m.id), "method_type": m.method_type, "label": m.label, "is_default": m.is_default} for m in methods]


@router.post("/methods")
async def save_payment_method(
    request: SavePaymentMethodRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    pm = PaymentMethod(
        user_id=current_user.id, method_type=request.method_type,
        label=request.label, details_json=json.dumps(request.details),
    )
    db.add(pm)
    await db.flush()
    await db.commit()
    return {"id": str(pm.id), "label": pm.label}


@router.delete("/methods/{method_id}")
async def delete_payment_method(method_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(PaymentMethod).where(PaymentMethod.id == uuid.UUID(method_id), PaymentMethod.user_id == current_user.id)
    result = await db.execute(stmt)
    pm = result.scalars().first()
    if not pm:
        raise HTTPException(status_code=404, detail="Method not found")
    pm.is_active = False
    await db.commit()
    return {"message": "Payment method removed"}


@router.patch("/methods/{method_id}/default")
async def set_default_method(method_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    # Unset all defaults
    stmt = select(PaymentMethod).where(PaymentMethod.user_id == current_user.id)
    result = await db.execute(stmt)
    for pm in result.scalars().all():
        pm.is_default = str(pm.id) == method_id
    await db.commit()
    return {"message": "Default payment method updated"}


# --- Admin ---
@router.post("/admin/initiate")
async def admin_initiate_payment(
    request: AdminInitiateRequest,
    current_user: User = Depends(get_current_staff),
    db: AsyncSession = Depends(get_db),
):
    svc = PaymentService(db)
    gw = PaymentGateway(request.gateway) if request.gateway in [g.value for g in PaymentGateway] else PaymentGateway.WALLET
    result = await svc.initiate_payment(PaymentRequest(
        user_id=request.user_id, amount=request.amount, gateway=gw,
        description=f"Staff-initiated: {request.reason}",
    ))
    if result.success:
        await _credit_wallet(db, uuid.UUID(request.user_id), result.net_amount, result.reference, f"Staff top-up: {request.reason}", request.gateway)
    await _record_payment_txn(db, uuid.UUID(request.user_id), result, "top_up", f"Staff-initiated: {request.reason}", initiated_by=current_user.id)
    log = ActivityLog(user_id=current_user.id, action="admin_initiate_payment", resource_type="payment", details=json.dumps({"user_id": request.user_id, "amount": request.amount, "reason": request.reason}))
    db.add(log)
    await db.commit()
    return result.model_dump()


@router.post("/admin/refund")
async def admin_refund(
    request: AdminRefundRequest,
    current_user: User = Depends(get_current_staff),
    db: AsyncSession = Depends(get_db),
):
    svc = PaymentService(db)
    result = await svc.process_refund(request.transaction_id, request.amount, request.reason, str(current_user.id))
    await db.commit()
    return result.model_dump()


@router.post("/admin/adjust")
async def admin_adjust(
    request: AdminAdjustRequest,
    current_user: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    user_id = uuid.UUID(request.user_id)
    stmt = select(Wallet).where(Wallet.user_id == user_id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")
    new_balance = wallet.balance + request.amount
    if new_balance < 0:
        raise HTTPException(status_code=400, detail=f"Adjustment would result in negative balance ({new_balance:,.2f})")
    wallet.balance = new_balance
    ref = f"TS-ADJ-{uuid.uuid4().hex[:8].upper()}"
    txn = WalletTransaction(
        wallet_id=wallet.id, type=WalletTransactionType.TOP_UP if request.amount > 0 else WalletTransactionType.PAYMENT,
        amount=request.amount, balance_after=wallet.balance,
        description=f"Admin adjustment: {request.reason}", reference=ref,
    )
    db.add(txn)
    log = ActivityLog(user_id=current_user.id, action="admin_adjust_balance", resource_type="wallet", resource_id=str(wallet.id), details=json.dumps({"amount": request.amount, "reason": request.reason, "target_user": request.user_id}))
    db.add(log)
    await db.commit()
    return {"message": f"Balance adjusted by KES {request.amount:,.0f}", "new_balance": wallet.balance, "reference": ref}


@router.get("/admin/transactions")
async def admin_list_transactions(
    page: int = 1, limit: int = 20, gateway: Optional[str] = None, status: Optional[str] = None,
    current_user: User = Depends(get_current_staff),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(PaymentTransaction).order_by(desc(PaymentTransaction.created_at))
    if gateway:
        stmt = stmt.where(PaymentTransaction.gateway == gateway)
    if status:
        stmt = stmt.where(PaymentTransaction.status == status)
    stmt = stmt.offset((page - 1) * limit).limit(limit)
    result = await db.execute(stmt)
    txns = result.scalars().all()
    return {
        "items": [{"id": str(t.id), "reference": t.reference, "gateway": t.gateway, "amount": t.amount, "fee": t.fee, "status": t.status, "created_at": t.created_at.isoformat() if t.created_at else None} for t in txns],
        "page": page, "limit": limit,
    }


@router.get("/admin/reconciliation")
async def admin_reconciliation(
    current_user: User = Depends(require_role(UserRole.FINANCE_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    from sqlalchemy import func
    stmt = select(PaymentTransaction.gateway, func.count(), func.sum(PaymentTransaction.amount), func.sum(PaymentTransaction.fee)).where(PaymentTransaction.status == "completed").group_by(PaymentTransaction.gateway)
    result = await db.execute(stmt)
    rows = result.all()
    return {"gateways": [{"gateway": r[0], "count": r[1], "total_amount": r[2] or 0, "total_fees": r[3] or 0} for r in rows]}
