import { useState } from 'react'
import { motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { referralsApi } from '../services/api'
import {
  Copy, Share2, Check, Gift, UserPlus, DollarSign,
  ChevronDown, ChevronUp, Trophy, Users, TrendingUp,
  ArrowRight,
} from 'lucide-react'
import { SEOHead } from '../components/shared/SEOHead'
import { useAuth } from '../contexts/AuthContext'

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
}

interface FAQ {
  question: string
  answer: string
}

const faqs: FAQ[] = [
  {
    question: 'How does the referral program work?',
    answer: 'Share your unique referral link with friends. When they sign up and make their first booking or savings deposit, both you and your friend earn KES 500 in wallet credit.',
  },
  {
    question: 'Is there a limit to how many people I can refer?',
    answer: 'No! You can refer as many friends as you like. There is no cap on referral rewards.',
  },
  {
    question: 'When do I receive my referral bonus?',
    answer: 'Your bonus is credited to your wallet within 24 hours of your friend completing their first qualifying action (booking or savings deposit of at least KES 1,000).',
  },
  {
    question: 'Can I share my referral code on social media?',
    answer: 'Absolutely! Share it anywhere you like -- social media, messaging apps, email, or in person.',
  },
  {
    question: 'What if my friend already has an account?',
    answer: 'Referral rewards are only available for new users who sign up using your referral link or code.',
  },
]

function FAQItem({ faq }: { faq: FAQ }) {
  const [open, setOpen] = useState(false)
  return (
    <motion.div
      variants={itemVariants}
      className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden"
    >
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
      >
        <span className="font-semibold text-gray-900 dark:text-white">{faq.question}</span>
        {open ? (
          <ChevronUp className="w-5 h-5 text-gray-500 flex-shrink-0" />
        ) : (
          <ChevronDown className="w-5 h-5 text-gray-500 flex-shrink-0" />
        )}
      </button>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="px-6 pb-4 text-gray-600 dark:text-gray-400"
        >
          {faq.answer}
        </motion.div>
      )}
    </motion.div>
  )
}

export function ReferralPage() {
  const { user, isAuthenticated } = useAuth()
  const [copied, setCopied] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)

  // Fetch real referral data from API
  const { data: codeData, isError: codeError } = useQuery({
    queryKey: ['referral-code'],
    queryFn: () => referralsApi.getCode(),
    enabled: isAuthenticated,
  })
  const { data: statsData } = useQuery({
    queryKey: ['referral-stats'],
    queryFn: () => referralsApi.stats(),
    enabled: isAuthenticated,
  })
  const { data: leaderboardData } = useQuery({
    queryKey: ['referral-leaderboard'],
    queryFn: () => referralsApi.leaderboard(10),
  })

  const referralData = {
    referral_code: codeData?.data?.code || codeData?.data?.referral_code || (user?.id ? `TRAVEL${user.id.slice(0, 6).toUpperCase()}` : 'TRAVEL123'),
    total_referrals: statsData?.data?.total_referrals || 0,
    pending_referrals: statsData?.data?.pending || 0,
    successful_referrals: statsData?.data?.successful || 0,
    total_earned: statsData?.data?.total_earned || 0,
    leaderboard: leaderboardData?.data?.items || leaderboardData?.data || [],
  }

  const referralCode = referralData?.referral_code ?? 'TRAVEL123'
  const referralLink = `${window.location.origin}/signup?ref=${referralCode}`

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(referralCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(referralLink)
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 2000)
  }

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(`Join TravelSaver and we both earn KES 500! Use my referral code: ${referralCode}\n${referralLink}`)
    window.open(`https://wa.me/?text=${text}`, '_blank')
  }

  const handleShareTwitter = () => {
    const text = encodeURIComponent(`I'm saving smart with @TravelSaver! Join using my link and we both earn KES 500 ${referralLink}`)
    window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank')
  }

  const handleShareEmail = () => {
    const subject = encodeURIComponent('Join TravelSaver - We both earn KES 500!')
    const body = encodeURIComponent(`Hey!\n\nI've been using TravelSaver to save for my trips and I love it. If you sign up with my referral link, we both get KES 500 in wallet credit!\n\nSign up here: ${referralLink}\n\nOr use my code: ${referralCode}`)
    window.open(`mailto:?subject=${subject}&body=${body}`)
  }

  const stats = [
    { label: 'Total Referrals', value: referralData?.total_referrals ?? 0, icon: Users, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-100 dark:bg-blue-900/30' },
    { label: 'Pending', value: referralData?.pending_referrals ?? 0, icon: TrendingUp, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-100 dark:bg-amber-900/30' },
    { label: 'Successful', value: referralData?.successful_referrals ?? 0, icon: Check, color: 'text-green-600 dark:text-green-400', bg: 'bg-green-100 dark:bg-green-900/30' },
    { label: 'Total Earned', value: `KES ${(referralData?.total_earned ?? 0).toLocaleString()}`, icon: DollarSign, color: 'text-teal-600 dark:text-teal-400', bg: 'bg-teal-100 dark:bg-teal-900/30' },
  ]

  const steps = [
    { icon: Share2, title: 'Share', description: 'Share your unique referral code or link with friends and family.' },
    { icon: UserPlus, title: 'Friend Signs Up', description: 'Your friend creates an account and makes their first booking or deposit.' },
    { icon: Gift, title: 'Both Earn', description: 'You and your friend each receive KES 500 in wallet credit!' },
  ]

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SEOHead
        title="Referral Program"
        description="Invite friends to TravelSaver and earn KES 500 for each successful referral. Share your code and start earning today!"
      />

      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-teal-600 via-teal-700 to-emerald-800 dark:from-teal-800 dark:via-teal-900 dark:to-emerald-950 py-20 overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-64 h-64 bg-white rounded-full blur-3xl" />
          <div className="absolute bottom-10 right-10 w-96 h-96 bg-emerald-300 rounded-full blur-3xl" />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm rounded-full px-4 py-2 mb-6">
              <Gift className="w-5 h-5 text-white" />
              <span className="text-white font-medium">Referral Program</span>
            </div>
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-4">
              Invite Friends, Earn{' '}
              <span className="text-amber-300">KES 500</span> Each
            </h1>
            <p className="text-xl text-teal-100 max-w-2xl mx-auto">
              Share TravelSaver with your friends and family. When they sign up and take action, you both get rewarded!
            </p>
          </motion.div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
        {/* Referral Code Card */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl dark:shadow-gray-900/50 p-8 max-w-2xl mx-auto text-center">
            {codeError && (
              <p className="text-red-500 text-sm mb-3">Could not load your referral code. Showing a fallback code below.</p>
            )}
            <h2 className="text-lg font-semibold text-gray-600 dark:text-gray-400 mb-2">Your Referral Code</h2>
            <div className="flex items-center justify-center gap-4 mb-6">
              <div className="text-4xl md:text-5xl font-mono font-bold text-teal-600 dark:text-teal-400 tracking-widest bg-teal-50 dark:bg-teal-900/30 px-8 py-4 rounded-xl border-2 border-dashed border-teal-300 dark:border-teal-700">
                {referralCode}
              </div>
              <button
                onClick={handleCopyCode}
                className="p-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl transition-colors"
                title="Copy code"
              >
                {copied ? <Check className="w-6 h-6" /> : <Copy className="w-6 h-6" />}
              </button>
            </div>

            {/* Share Buttons */}
            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={handleCopyLink}
                className="flex items-center gap-2 px-5 py-2.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg transition-colors font-medium"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedLink ? 'Copied!' : 'Copy Link'}
              </button>
              <button
                onClick={handleShareWhatsApp}
                className="flex items-center gap-2 px-5 py-2.5 bg-green-500 hover:bg-green-600 text-white rounded-lg transition-colors font-medium"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                WhatsApp
              </button>
              <button
                onClick={handleShareTwitter}
                className="flex items-center gap-2 px-5 py-2.5 bg-sky-500 hover:bg-sky-600 text-white rounded-lg transition-colors font-medium"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/></svg>
                Twitter
              </button>
              <button
                onClick={handleShareEmail}
                className="flex items-center gap-2 px-5 py-2.5 bg-purple-500 hover:bg-purple-600 text-white rounded-lg transition-colors font-medium"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                Email
              </button>
            </div>
          </div>
        </motion.section>

        {/* Stats */}
        <motion.section
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
        >
          <h2 className="text-2xl font-bold text-center mb-8 text-gray-900 dark:text-white">Your Referral Stats</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {stats.map((stat) => (
              <motion.div
                key={stat.label}
                variants={itemVariants}
                className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm dark:shadow-gray-900/30 text-center"
              >
                <div className={`inline-flex p-3 rounded-xl ${stat.bg} mb-3`}>
                  <stat.icon className={`w-6 h-6 ${stat.color}`} />
                </div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">{stat.value}</div>
                <div className="text-sm text-gray-500 dark:text-gray-400">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* How It Works */}
        <motion.section
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
        >
          <h2 className="text-2xl font-bold text-center mb-8 text-gray-900 dark:text-white">How It Works</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {steps.map((step, index) => (
              <motion.div
                key={step.title}
                variants={itemVariants}
                className="relative bg-white dark:bg-gray-800 rounded-xl p-8 shadow-sm dark:shadow-gray-900/30 text-center"
              >
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 w-8 h-8 bg-teal-600 text-white rounded-full flex items-center justify-center font-bold text-sm">
                  {index + 1}
                </div>
                <div className="inline-flex p-4 bg-teal-100 dark:bg-teal-900/30 rounded-2xl mb-4 mt-2">
                  <step.icon className="w-8 h-8 text-teal-600 dark:text-teal-400" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{step.title}</h3>
                <p className="text-gray-600 dark:text-gray-400">{step.description}</p>
                {index < steps.length - 1 && (
                  <ArrowRight className="hidden md:block absolute -right-5 top-1/2 -translate-y-1/2 w-6 h-6 text-teal-400" />
                )}
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* Leaderboard */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
        >
          <h2 className="text-2xl font-bold text-center mb-8 text-gray-900 dark:text-white">
            <Trophy className="inline-block w-7 h-7 text-amber-500 mr-2 -mt-1" />
            Referral Leaderboard
          </h2>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm dark:shadow-gray-900/30 overflow-hidden max-w-2xl mx-auto">
            <div className="grid grid-cols-12 gap-2 px-6 py-3 bg-gray-50 dark:bg-gray-700/50 text-sm font-semibold text-gray-500 dark:text-gray-400">
              <div className="col-span-2">Rank</div>
              <div className="col-span-5">Name</div>
              <div className="col-span-2 text-center">Referrals</div>
              <div className="col-span-3 text-right">Earned</div>
            </div>
            {referralData?.leaderboard?.map((entry: any) => (
              <div
                key={entry.rank}
                className="grid grid-cols-12 gap-2 px-6 py-3 border-t border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors"
              >
                <div className="col-span-2 font-bold text-gray-900 dark:text-white">
                  {entry.rank <= 3 ? (
                    <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-sm ${
                      entry.rank === 1 ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-600' :
                      entry.rank === 2 ? 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200' :
                      'bg-orange-100 dark:bg-orange-900/40 text-orange-600'
                    }`}>
                      {entry.rank}
                    </span>
                  ) : entry.rank}
                </div>
                <div className="col-span-5 text-gray-900 dark:text-white">{entry.name}</div>
                <div className="col-span-2 text-center text-gray-600 dark:text-gray-400">{entry.referrals}</div>
                <div className="col-span-3 text-right font-semibold text-teal-600 dark:text-teal-400">KES {entry.earned.toLocaleString()}</div>
              </div>
            ))}
          </div>
        </motion.section>

        {/* FAQ */}
        <motion.section
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="max-w-2xl mx-auto"
        >
          <h2 className="text-2xl font-bold text-center mb-8 text-gray-900 dark:text-white">Frequently Asked Questions</h2>
          <div className="space-y-3">
            {faqs.map((faq) => (
              <FAQItem key={faq.question} faq={faq} />
            ))}
          </div>
        </motion.section>
      </div>
    </div>
  )
}
