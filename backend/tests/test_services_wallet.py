"""Tests for WalletService — direct service-layer tests."""
import pytest
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.savings import Wallet, WalletTransaction, WalletTransactionType
from app.models.user import User
from app.services.wallet_service import (
    WalletService,
    InsufficientBalanceError,
    WalletInactiveError,
    DailyLimitExceededError,
    MonthlyLimitExceededError,
    WalletError,
)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_topup_increases_balance(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """top_up adds funds and records a TOP_UP transaction."""
    svc = WalletService(db)
    initial_balance = test_wallet.balance

    wallet, txn = await svc.top_up(test_user.id, 5000.0, payment_method="mpesa")

    assert wallet.balance == initial_balance + 5000.0
    assert txn.type == WalletTransactionType.TOP_UP
    assert txn.amount == 5000.0
    assert txn.balance_after == wallet.balance
    assert "mpesa" in txn.description.lower()


@pytest.mark.asyncio
async def test_pay_decreases_balance(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """pay debits funds and records a PAYMENT transaction."""
    svc = WalletService(db)
    initial_balance = test_wallet.balance

    wallet, txn = await svc.pay(test_user.id, 10000.0, description="Booking payment")

    assert wallet.balance == initial_balance - 10000.0
    assert txn.type == WalletTransactionType.PAYMENT
    assert txn.amount == -10000.0
    assert txn.balance_after == wallet.balance


@pytest.mark.asyncio
async def test_pay_insufficient_balance_fails(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """pay raises InsufficientBalanceError when balance is too low."""
    svc = WalletService(db)
    excess = test_wallet.balance + 1.0

    with pytest.raises(InsufficientBalanceError):
        await svc.pay(test_user.id, excess)


@pytest.mark.asyncio
async def test_transfer_between_users(
    db: AsyncSession, test_user: User, test_user2: User,
    test_wallet: Wallet, test_wallet2: Wallet,
):
    """transfer moves funds between wallets and creates paired transactions."""
    svc = WalletService(db)
    sender_initial = test_wallet.balance
    recipient_initial = test_wallet2.balance
    amount = 15000.0

    sender_txn, recipient_txn = await svc.transfer(
        sender_id=test_user.id,
        recipient_id=test_user2.id,
        amount=amount,
    )

    # Sender debited
    await db.refresh(test_wallet)
    assert test_wallet.balance == sender_initial - amount
    assert sender_txn.type == WalletTransactionType.TRANSFER_OUT
    assert sender_txn.amount == -amount

    # Recipient credited
    await db.refresh(test_wallet2)
    assert test_wallet2.balance == recipient_initial + amount
    assert recipient_txn.type == WalletTransactionType.TRANSFER_IN
    assert recipient_txn.amount == amount

    # Both share the same reference
    assert sender_txn.reference == recipient_txn.reference


@pytest.mark.asyncio
async def test_daily_limit_enforcement(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """pay raises DailyLimitExceededError when daily limit would be exceeded."""
    svc = WalletService(db)

    # Set a very low daily limit
    test_wallet.daily_limit = 1000.0
    # Give enough balance
    test_wallet.balance = 500000.0
    await db.flush()

    # First payment should succeed (under limit)
    await svc.pay(test_user.id, 800.0, description="first")

    # Second payment should fail (800 + 500 > 1000)
    with pytest.raises(DailyLimitExceededError):
        await svc.pay(test_user.id, 500.0, description="second")


@pytest.mark.asyncio
async def test_monthly_limit_enforcement(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """pay raises MonthlyLimitExceededError when monthly limit would be exceeded."""
    svc = WalletService(db)

    # Set a low monthly limit but high daily limit
    test_wallet.monthly_limit = 2000.0
    test_wallet.daily_limit = 500000.0
    test_wallet.balance = 500000.0
    await db.flush()

    await svc.pay(test_user.id, 1500.0, description="first")

    with pytest.raises(MonthlyLimitExceededError):
        await svc.pay(test_user.id, 1000.0, description="second")


@pytest.mark.asyncio
async def test_freeze_blocks_transactions(
    db: AsyncSession, test_user: User, admin_user: User, test_wallet: Wallet,
):
    """Frozen wallet rejects top-ups and payments."""
    svc = WalletService(db)

    # Freeze the wallet
    await svc.freeze_wallet(test_user.id, admin_user.id)
    assert test_wallet.is_frozen is True

    with pytest.raises(WalletInactiveError, match="frozen"):
        await svc.top_up(test_user.id, 1000.0)

    with pytest.raises(WalletInactiveError, match="frozen"):
        await svc.pay(test_user.id, 1000.0)

    # Unfreeze restores functionality
    await svc.unfreeze_wallet(test_user.id, admin_user.id)
    wallet, txn = await svc.top_up(test_user.id, 1000.0)
    assert txn.amount == 1000.0


@pytest.mark.asyncio
async def test_cashback_credit(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """credit_cashback increases balance and records CASHBACK transaction."""
    svc = WalletService(db)
    initial_balance = test_wallet.balance

    txn = await svc.credit_cashback(
        test_user.id, 750.0, "Booking cashback", "CB-REF123",
    )

    await db.refresh(test_wallet)
    assert test_wallet.balance == initial_balance + 750.0
    assert txn.type == WalletTransactionType.CASHBACK
    assert txn.amount == 750.0
    assert txn.reference == "CB-REF123"


@pytest.mark.asyncio
async def test_transaction_history_pagination(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """get_transaction_history returns paginated results."""
    svc = WalletService(db)

    # Create several transactions
    for i in range(5):
        await svc.top_up(test_user.id, 100.0 * (i + 1), reference=f"TU-TEST-{i}")

    # Page 1
    txns_page1, total = await svc.get_transaction_history(test_user.id, skip=0, limit=3)
    assert total == 5
    assert len(txns_page1) == 3

    # Page 2
    txns_page2, total2 = await svc.get_transaction_history(test_user.id, skip=3, limit=3)
    assert total2 == 5
    assert len(txns_page2) == 2

    # No overlap
    ids_page1 = {t.id for t in txns_page1}
    ids_page2 = {t.id for t in txns_page2}
    assert ids_page1.isdisjoint(ids_page2)
