'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import {
  HiOutlineMail,
  HiOutlineInbox,
  HiOutlineRefresh,
  HiOutlineSearch,
  HiOutlineReply,
  HiOutlinePaperAirplane,
  HiOutlineTrash,
  HiOutlineCheck,
  HiOutlineExclamation,
  HiOutlineChevronLeft,
  HiOutlineMenuAlt2,
} from 'react-icons/hi'

// ─── Agent IDs ───────────────────────────────────────────────
const EMAIL_FETCHER_ID = '69995e21746ef9435cac7e23'
const EMAIL_REPLY_MANAGER_ID = '69995e33bdf6b4ca4c1bee35'
const REPLY_SENDER_ID = '69995e22bdf6b4ca4c1bee2f'

// ─── Theme Variables ─────────────────────────────────────────
const THEME_VARS: React.CSSProperties & Record<string, string> = {
  '--background': '0 0% 100%',
  '--foreground': '222 47% 11%',
  '--card': '0 0% 98%',
  '--card-foreground': '222 47% 11%',
  '--primary': '222 47% 25%',
  '--primary-foreground': '0 0% 98%',
  '--secondary': '210 20% 94%',
  '--secondary-foreground': '222 47% 11%',
  '--muted': '210 15% 95%',
  '--muted-foreground': '215 16% 47%',
  '--accent': '210 20% 94%',
  '--accent-foreground': '222 47% 11%',
  '--destructive': '0 84% 60%',
  '--destructive-foreground': '0 0% 98%',
  '--border': '214 20% 88%',
  '--input': '214 20% 88%',
  '--ring': '222 47% 25%',
  '--radius': '0.875rem',
}

// ─── TypeScript Interfaces ───────────────────────────────────
interface Email {
  sender_name: string
  sender_email: string
  subject: string
  snippet: string
  timestamp: string
  thread_id: string
  message_id: string
  category: string
  is_unread: boolean
}

interface DraftReply {
  draft_reply: string
  reply_subject: string
  email_type: string
  tone_used: string
  key_points_addressed: string[]
  word_count: number
  thread_id: string
  sender_name: string
  sender_email: string
  analysis_summary: string
}

interface SendResult {
  status: string
  message_id: string
  thread_id: string
  sent_at: string
  recipient: string
  error: string
}

// ─── Category Badge Config ───────────────────────────────────
function getCategoryStyle(category: string): string {
  const cat = (category ?? '').toLowerCase()
  if (cat.includes('inquiry') || cat.includes('question')) return 'bg-blue-50 text-blue-700 border-blue-200'
  if (cat.includes('meeting')) return 'bg-purple-50 text-purple-700 border-purple-200'
  if (cat.includes('follow')) return 'bg-amber-50 text-amber-700 border-amber-200'
  if (cat.includes('internal')) return 'bg-green-50 text-green-700 border-green-200'
  if (cat.includes('sales')) return 'bg-rose-50 text-rose-700 border-rose-200'
  return 'bg-slate-50 text-slate-700 border-slate-200'
}

// ─── Relative Time Formatter ─────────────────────────────────
function formatRelativeTime(timestamp: string): string {
  if (!timestamp) return ''
  try {
    const date = new Date(timestamp)
    if (isNaN(date.getTime())) return timestamp
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMin = Math.floor(diffMs / 60000)
    if (diffMin < 1) return 'Just now'
    if (diffMin < 60) return `${diffMin}m ago`
    const diffHr = Math.floor(diffMin / 60)
    if (diffHr < 24) return `${diffHr}h ago`
    const diffDay = Math.floor(diffHr / 24)
    if (diffDay === 1) return 'Yesterday'
    if (diffDay < 7) return `${diffDay}d ago`
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  } catch {
    return timestamp
  }
}

// ─── Initials Avatar ─────────────────────────────────────────
function getInitials(name: string): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

const AVATAR_COLORS = [
  'bg-blue-500', 'bg-purple-500', 'bg-emerald-500', 'bg-amber-500',
  'bg-rose-500', 'bg-cyan-500', 'bg-indigo-500', 'bg-teal-500',
]

function getAvatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < (name ?? '').length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

// ─── Markdown Renderer ──────────────────────────────────────
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ─── Safe JSON Parser ────────────────────────────────────────
function safeParseResult(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  if (typeof raw === 'object') return raw as Record<string, unknown>
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch {
      return {}
    }
  }
  return {}
}

// ─── Sample Data ─────────────────────────────────────────────
const SAMPLE_EMAILS: Email[] = [
  {
    sender_name: 'Sarah Chen',
    sender_email: 'sarah.chen@acmecorp.com',
    subject: 'Q1 Marketing Strategy Review',
    snippet: 'Hi, I wanted to follow up on our discussion about the Q1 marketing budget. Could we schedule a call this week to finalize the social media allocation?',
    timestamp: new Date(Date.now() - 2 * 3600000).toISOString(),
    thread_id: 'thread_001',
    message_id: 'msg_001',
    category: 'meeting',
    is_unread: true,
  },
  {
    sender_name: 'James Whitfield',
    sender_email: 'j.whitfield@vendorx.io',
    subject: 'Re: Partnership Proposal',
    snippet: 'Thanks for sending over the proposal. We have reviewed it internally and have a few questions regarding the revenue share model outlined in Section 3.',
    timestamp: new Date(Date.now() - 5 * 3600000).toISOString(),
    thread_id: 'thread_002',
    message_id: 'msg_002',
    category: 'sales',
    is_unread: true,
  },
  {
    sender_name: 'Priya Patel',
    sender_email: 'priya@internalteam.com',
    subject: 'Sprint Retrospective Notes',
    snippet: 'Attached are the notes from our sprint retrospective. Key takeaway: we need to improve our code review process. Let me know your thoughts.',
    timestamp: new Date(Date.now() - 24 * 3600000).toISOString(),
    thread_id: 'thread_003',
    message_id: 'msg_003',
    category: 'internal',
    is_unread: false,
  },
  {
    sender_name: 'Michael Torres',
    sender_email: 'mtorres@clientabc.com',
    subject: 'Feature Request: Export Dashboard',
    snippet: 'Our team has been using the analytics dashboard daily. We would love to have an export-to-PDF feature for the monthly reports. Is this on your roadmap?',
    timestamp: new Date(Date.now() - 48 * 3600000).toISOString(),
    thread_id: 'thread_004',
    message_id: 'msg_004',
    category: 'inquiry',
    is_unread: false,
  },
  {
    sender_name: 'Emily Watson',
    sender_email: 'emily.watson@follow.io',
    subject: 'Follow-up: Invoice #4521',
    snippet: 'Just checking in on invoice #4521 sent on Feb 10th. Could you confirm receipt and expected payment date? Happy to resend if needed.',
    timestamp: new Date(Date.now() - 72 * 3600000).toISOString(),
    thread_id: 'thread_005',
    message_id: 'msg_005',
    category: 'follow-up',
    is_unread: false,
  },
]

const SAMPLE_DRAFT: DraftReply = {
  draft_reply: 'Hi Sarah,\n\nThank you for following up on the Q1 marketing strategy discussion. I would be happy to schedule a call this week to finalize the social media budget allocation.\n\nI have Thursday afternoon or Friday morning available. Would either of those work for you? I will prepare the updated budget breakdown to share during our call.\n\nLooking forward to connecting.\n\nBest regards',
  reply_subject: 'Re: Q1 Marketing Strategy Review',
  email_type: 'meeting',
  tone_used: 'Professional & Friendly',
  key_points_addressed: [
    'Acknowledged the follow-up request',
    'Proposed available meeting times',
    'Committed to preparing budget breakdown',
  ],
  word_count: 62,
  thread_id: 'thread_001',
  sender_name: 'Sarah Chen',
  sender_email: 'sarah.chen@acmecorp.com',
  analysis_summary: 'The sender is requesting a follow-up meeting to finalize Q1 marketing budget. The tone is professional and collaborative. Time-sensitive as it references scheduling this week.',
}

// ─── Category Filter Chips ──────────────────────────────────
const CATEGORIES = ['All', 'Inquiry', 'Meeting', 'Follow-up', 'Internal', 'Sales']

// ─── Inbox Skeleton ──────────────────────────────────────────
function InboxSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-start gap-3 p-3 rounded-xl">
          <Skeleton className="h-10 w-10 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Email List Item ─────────────────────────────────────────
function EmailListItem({
  email,
  isSelected,
  onClick,
}: {
  email: Email
  isSelected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full text-left p-3.5 rounded-xl transition-all duration-200 border group',
        isSelected
          ? 'bg-white/90 border-slate-300 shadow-md'
          : 'bg-white/40 border-transparent hover:bg-white/70 hover:border-slate-200 hover:shadow-sm'
      )}
    >
      <div className="flex items-start gap-3">
        <div className={cn('h-10 w-10 rounded-full shrink-0 flex items-center justify-center text-white text-sm font-semibold', getAvatarColor(email.sender_name))}>
          {getInitials(email.sender_name)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className={cn('text-sm truncate', email.is_unread ? 'font-semibold text-foreground' : 'font-medium text-foreground/80')}>
              {email.sender_name ?? 'Unknown'}
            </span>
            <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
              {formatRelativeTime(email.timestamp)}
            </span>
          </div>
          <div className="flex items-center gap-2 mb-1">
            {email.is_unread && (
              <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
            )}
            <p className={cn('text-sm truncate', email.is_unread ? 'font-semibold' : 'font-medium text-foreground/70')}>
              {email.subject ?? 'No Subject'}
            </p>
          </div>
          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
            {email.snippet ?? ''}
          </p>
          {email.category && (
            <Badge variant="outline" className={cn('mt-2 text-[10px] px-1.5 py-0 h-5 font-medium', getCategoryStyle(email.category))}>
              {email.category}
            </Badge>
          )}
        </div>
      </div>
    </button>
  )
}

// ─── Agent Status Panel ──────────────────────────────────────
function AgentStatusPanel({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    { id: EMAIL_FETCHER_ID, name: 'Email Fetcher', purpose: 'Retrieves inbox emails' },
    { id: EMAIL_REPLY_MANAGER_ID, name: 'Reply Manager', purpose: 'Drafts intelligent replies' },
    { id: REPLY_SENDER_ID, name: 'Reply Sender', purpose: 'Sends composed replies' },
  ]
  return (
    <Card className="backdrop-blur-[16px] bg-white/75 border border-white/20 shadow-md">
      <CardHeader className="py-3 px-4">
        <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Agent Status</CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-3 pt-0 space-y-2">
        {agents.map((agent) => (
          <div key={agent.id} className="flex items-center gap-2.5">
            <span className={cn('h-2 w-2 rounded-full shrink-0 transition-colors', activeAgentId === agent.id ? 'bg-green-500 animate-pulse' : 'bg-slate-300')} />
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{agent.name}</p>
              <p className="text-[10px] text-muted-foreground truncate">{agent.purpose}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// ─── ErrorBoundary ───────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Main Page ───────────────────────────────────────────────
export default function Page() {
  // State
  const [emails, setEmails] = useState<Email[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('All')
  const [sampleMode, setSampleMode] = useState(false)

  // Loading states
  const [fetchingEmails, setFetchingEmails] = useState(false)
  const [generatingReply, setGeneratingReply] = useState(false)
  const [sendingReply, setSendingReply] = useState(false)

  // Draft state
  const [draftData, setDraftData] = useState<DraftReply | null>(null)
  const [editedDraft, setEditedDraft] = useState('')
  const [editedWordCount, setEditedWordCount] = useState(0)

  // Status messages
  const [fetchError, setFetchError] = useState('')
  const [replyError, setReplyError] = useState('')
  const [sendStatus, setSendStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [sendMessage, setSendMessage] = useState('')

  // Active agent tracking
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Mobile sidebar
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // Refs
  const mountedRef = useRef(true)

  // ── Fetch Emails ────────────────────────────────────────────
  const fetchEmails = useCallback(async () => {
    if (sampleMode) return
    setFetchingEmails(true)
    setFetchError('')
    setActiveAgentId(EMAIL_FETCHER_ID)
    try {
      const result = await callAIAgent('Fetch my recent emails', EMAIL_FETCHER_ID)
      if (!mountedRef.current) return
      if (result.success) {
        const parsed = safeParseResult(result.response?.result)
        const fetchedEmails = Array.isArray(parsed?.emails) ? parsed.emails as Email[] : []
        setEmails(fetchedEmails)
        setTotalCount(typeof parsed?.total_count === 'number' ? parsed.total_count : fetchedEmails.length)
      } else {
        setFetchError(result.error ?? result.response?.message ?? 'Failed to fetch emails')
      }
    } catch (err) {
      if (mountedRef.current) {
        setFetchError(err instanceof Error ? err.message : 'Network error')
      }
    } finally {
      if (mountedRef.current) {
        setFetchingEmails(false)
        setActiveAgentId(null)
      }
    }
  }, [sampleMode])

  // ── Generate Reply ──────────────────────────────────────────
  const generateReply = useCallback(async () => {
    if (!selectedEmail) return
    if (sampleMode) {
      setDraftData(SAMPLE_DRAFT)
      setEditedDraft(SAMPLE_DRAFT.draft_reply)
      setEditedWordCount(SAMPLE_DRAFT.word_count)
      return
    }
    setGeneratingReply(true)
    setReplyError('')
    setDraftData(null)
    setSendStatus('idle')
    setActiveAgentId(EMAIL_REPLY_MANAGER_ID)
    try {
      const message = `Generate a professional reply to this email. Thread ID: ${selectedEmail.thread_id}, Subject: ${selectedEmail.subject}, From: ${selectedEmail.sender_name} (${selectedEmail.sender_email}), Email content: ${selectedEmail.snippet}`
      const result = await callAIAgent(message, EMAIL_REPLY_MANAGER_ID)
      if (!mountedRef.current) return
      if (result.success) {
        const parsed = safeParseResult(result.response?.result) as unknown as DraftReply
        if (parsed?.draft_reply) {
          setDraftData(parsed)
          setEditedDraft(parsed.draft_reply)
          const wc = (parsed.draft_reply ?? '').split(/\s+/).filter(Boolean).length
          setEditedWordCount(wc)
        } else {
          setReplyError('No draft was generated. Please try again.')
        }
      } else {
        setReplyError(result.error ?? result.response?.message ?? 'Failed to generate reply')
      }
    } catch (err) {
      if (mountedRef.current) {
        setReplyError(err instanceof Error ? err.message : 'Network error')
      }
    } finally {
      if (mountedRef.current) {
        setGeneratingReply(false)
        setActiveAgentId(null)
      }
    }
  }, [selectedEmail, sampleMode])

  // ── Send Reply ──────────────────────────────────────────────
  const sendReply = useCallback(async () => {
    if (!selectedEmail || !editedDraft) return
    if (sampleMode) {
      setSendStatus('success')
      setSendMessage('Reply sent successfully!')
      setTimeout(() => {
        if (mountedRef.current) {
          setDraftData(null)
          setEditedDraft('')
          setSendStatus('idle')
          setSendMessage('')
        }
      }, 3000)
      return
    }
    setSendingReply(true)
    setSendStatus('idle')
    setSendMessage('')
    setActiveAgentId(REPLY_SENDER_ID)
    try {
      const message = `Send this reply to the email thread. Thread ID: ${selectedEmail.thread_id}, Reply message: ${editedDraft}`
      const result = await callAIAgent(message, REPLY_SENDER_ID)
      if (!mountedRef.current) return
      if (result.success) {
        const parsed = safeParseResult(result.response?.result) as unknown as SendResult
        const st = (parsed?.status ?? '').toLowerCase()
        if (st === 'sent' || st === 'success' || st === 'delivered') {
          setSendStatus('success')
          setSendMessage(`Reply sent successfully to ${parsed?.recipient ?? selectedEmail.sender_email}!`)
          setTimeout(() => {
            if (mountedRef.current) {
              setDraftData(null)
              setEditedDraft('')
              setSendStatus('idle')
              setSendMessage('')
            }
          }, 4000)
        } else if (parsed?.error && parsed.error.length > 0) {
          setSendStatus('error')
          setSendMessage(parsed.error)
        } else {
          setSendStatus('success')
          setSendMessage(parsed?.status ?? 'Reply sent.')
        }
      } else {
        setSendStatus('error')
        setSendMessage(result.error ?? result.response?.message ?? 'Failed to send reply')
      }
    } catch (err) {
      if (mountedRef.current) {
        setSendStatus('error')
        setSendMessage(err instanceof Error ? err.message : 'Network error')
      }
    } finally {
      if (mountedRef.current) {
        setSendingReply(false)
        setActiveAgentId(null)
      }
    }
  }, [selectedEmail, editedDraft, sampleMode])

  // ── Discard Draft ───────────────────────────────────────────
  const discardDraft = useCallback(() => {
    setDraftData(null)
    setEditedDraft('')
    setEditedWordCount(0)
    setReplyError('')
    setSendStatus('idle')
    setSendMessage('')
  }, [])

  // ── Handle Draft Edit ───────────────────────────────────────
  const handleDraftEdit = useCallback((value: string) => {
    setEditedDraft(value)
    setEditedWordCount(value.split(/\s+/).filter(Boolean).length)
  }, [])

  // ── Sample Mode Toggle ─────────────────────────────────────
  useEffect(() => {
    if (sampleMode) {
      setEmails(SAMPLE_EMAILS)
      setTotalCount(SAMPLE_EMAILS.length)
      setFetchError('')
      setFetchingEmails(false)
    } else {
      setEmails([])
      setTotalCount(0)
      setSelectedEmail(null)
      setDraftData(null)
      setEditedDraft('')
      setEditedWordCount(0)
      setSendStatus('idle')
      setSendMessage('')
    }
  }, [sampleMode])

  // ── Initial Fetch ───────────────────────────────────────────
  useEffect(() => {
    mountedRef.current = true
    if (!sampleMode) {
      fetchEmails()
    }
    return () => {
      mountedRef.current = false
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Filter emails ───────────────────────────────────────────
  const filteredEmails = emails.filter((email) => {
    const matchesSearch =
      !searchQuery ||
      (email.sender_name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (email.subject ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (email.snippet ?? '').toLowerCase().includes(searchQuery.toLowerCase())
    const matchesCategory =
      activeCategory === 'All' ||
      (email.category ?? '').toLowerCase() === activeCategory.toLowerCase()
    return matchesSearch && matchesCategory
  })

  // ── Select email handler ────────────────────────────────────
  const handleSelectEmail = useCallback((email: Email) => {
    setSelectedEmail(email)
    setDraftData(null)
    setEditedDraft('')
    setEditedWordCount(0)
    setReplyError('')
    setSendStatus('idle')
    setSendMessage('')
    // On mobile, close sidebar
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false)
    }
  }, [])

  return (
    <ErrorBoundary>
      <div style={{ ...THEME_VARS, background: 'linear-gradient(135deg, hsl(210 20% 97%) 0%, hsl(220 25% 95%) 35%, hsl(200 20% 96%) 70%, hsl(230 15% 97%) 100%)' }} className="min-h-screen font-sans tracking-tight">
        {/* ── Top Header ─────────────────────────────────── */}
        <header className="sticky top-0 z-50 backdrop-blur-[16px] bg-white/75 border-b border-slate-200/60 shadow-sm">
          <div className="max-w-[1600px] mx-auto px-4 md:px-6 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="md:hidden p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                aria-label="Toggle sidebar"
              >
                <HiOutlineMenuAlt2 className="h-5 w-5 text-foreground" />
              </button>
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-md shadow-blue-500/20">
                  <HiOutlineMail className="h-4 w-4 text-white" />
                </div>
                <h1 className="text-base font-semibold text-foreground tracking-tight hidden sm:block">Smart Email Reply</h1>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="hidden sm:flex items-center gap-1.5 border-green-200 bg-green-50 text-green-700 text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                Gmail Connected
              </Badge>
              <div className="flex items-center gap-2">
                <label htmlFor="sample-toggle" className="text-xs font-medium text-muted-foreground cursor-pointer">Sample Data</label>
                <Switch id="sample-toggle" checked={sampleMode} onCheckedChange={setSampleMode} />
              </div>
            </div>
          </div>
        </header>

        {/* ── Main Layout ────────────────────────────────── */}
        <div className="max-w-[1600px] mx-auto flex h-[calc(100vh-3.5rem)] overflow-hidden">
          {/* ── Left Sidebar: Inbox ──────────────────────── */}
          <aside className={cn(
            'border-r border-slate-200/60 flex flex-col transition-all duration-300 bg-white/30 backdrop-blur-sm',
            sidebarOpen
              ? 'w-full md:w-[420px] md:min-w-[360px]'
              : 'w-0 min-w-0 overflow-hidden md:w-0 md:min-w-0'
          )}>
            {/* Search + Refresh */}
            <div className="px-4 pt-4 pb-2 space-y-3 shrink-0">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search emails..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-sm bg-white/70 border-slate-200 rounded-xl"
                  />
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={fetchEmails}
                  disabled={fetchingEmails || sampleMode}
                  className="h-9 w-9 rounded-xl border-slate-200 bg-white/70 shrink-0"
                  aria-label="Refresh inbox"
                >
                  <HiOutlineRefresh className={cn('h-4 w-4', fetchingEmails && 'animate-spin')} />
                </Button>
              </div>
              {/* Category Filters */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={cn(
                      'px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap transition-all duration-200',
                      activeCategory === cat
                        ? 'bg-foreground text-white shadow-sm'
                        : 'bg-white/60 text-muted-foreground hover:bg-white hover:text-foreground'
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <Separator className="bg-slate-200/60" />

            {/* Email count */}
            <div className="px-4 py-2 shrink-0">
              <p className="text-xs text-muted-foreground">
                {fetchingEmails ? 'Loading...' : `${filteredEmails.length} email${filteredEmails.length !== 1 ? 's' : ''}`}
                {totalCount > 0 && !fetchingEmails && ` of ${totalCount} total`}
              </p>
            </div>

            {/* Email List */}
            <ScrollArea className="flex-1">
              <div className="px-3 pb-3 space-y-1.5">
                {fetchingEmails ? (
                  <InboxSkeleton />
                ) : fetchError ? (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                    <div className="h-12 w-12 rounded-full bg-red-50 flex items-center justify-center mb-3">
                      <HiOutlineExclamation className="h-6 w-6 text-red-500" />
                    </div>
                    <p className="text-sm font-medium text-foreground mb-1">Failed to load emails</p>
                    <p className="text-xs text-muted-foreground mb-4 max-w-[240px]">{fetchError}</p>
                    <Button variant="outline" size="sm" onClick={fetchEmails} className="rounded-xl">
                      <HiOutlineRefresh className="h-3.5 w-3.5 mr-1.5" />
                      Retry
                    </Button>
                  </div>
                ) : filteredEmails.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                    <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
                      <HiOutlineInbox className="h-6 w-6 text-slate-400" />
                    </div>
                    <p className="text-sm font-medium text-foreground mb-1">No emails found</p>
                    <p className="text-xs text-muted-foreground mb-4">
                      {searchQuery || activeCategory !== 'All'
                        ? 'Try adjusting your filters'
                        : 'Your inbox is empty'}
                    </p>
                    {!sampleMode && (
                      <Button variant="outline" size="sm" onClick={fetchEmails} className="rounded-xl">
                        <HiOutlineRefresh className="h-3.5 w-3.5 mr-1.5" />
                        Refresh
                      </Button>
                    )}
                  </div>
                ) : (
                  filteredEmails.map((email) => (
                    <EmailListItem
                      key={email.message_id ?? email.thread_id}
                      email={email}
                      isSelected={selectedEmail?.message_id === email.message_id}
                      onClick={() => handleSelectEmail(email)}
                    />
                  ))
                )}
              </div>
            </ScrollArea>

            {/* Agent Status at bottom of sidebar */}
            <div className="px-3 pb-3 shrink-0">
              <AgentStatusPanel activeAgentId={activeAgentId} />
            </div>
          </aside>

          {/* ── Right Panel: Detail & Reply ──────────────── */}
          <main className={cn(
            'flex-1 flex flex-col overflow-hidden transition-all duration-300',
            !sidebarOpen ? 'w-full' : ''
          )}>
            {!selectedEmail ? (
              /* No email selected placeholder */
              <div className="flex-1 flex flex-col items-center justify-center px-4">
                <div className="h-20 w-20 rounded-2xl bg-white/70 backdrop-blur-[16px] border border-slate-200/60 shadow-lg flex items-center justify-center mb-6">
                  <HiOutlineMail className="h-10 w-10 text-slate-300" />
                </div>
                <h2 className="text-lg font-semibold text-foreground mb-2">Select an email to view</h2>
                <p className="text-sm text-muted-foreground text-center max-w-[280px] leading-relaxed">
                  Choose an email from your inbox to read and generate an AI-powered reply.
                </p>
              </div>
            ) : (
              <ScrollArea className="flex-1">
                <div className="p-4 md:p-6 space-y-5 max-w-3xl mx-auto w-full">
                  {/* Mobile back button */}
                  <button
                    type="button"
                    onClick={() => {
                      setSidebarOpen(true)
                      setSelectedEmail(null)
                      discardDraft()
                    }}
                    className="md:hidden flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2"
                  >
                    <HiOutlineChevronLeft className="h-4 w-4" />
                    Back to Inbox
                  </button>

                  {/* ── Email Detail Card ───────────────────── */}
                  <Card className="backdrop-blur-[16px] bg-white/75 border border-white/20 shadow-lg rounded-2xl overflow-hidden">
                    <CardHeader className="pb-3">
                      <div className="flex items-start gap-3">
                        <div className={cn('h-11 w-11 rounded-full shrink-0 flex items-center justify-center text-white text-sm font-semibold', getAvatarColor(selectedEmail.sender_name))}>
                          {getInitials(selectedEmail.sender_name)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2 mb-0.5">
                            <div className="min-w-0">
                              <CardTitle className="text-base font-semibold truncate">{selectedEmail.sender_name ?? 'Unknown'}</CardTitle>
                              <p className="text-xs text-muted-foreground truncate mt-0.5">{selectedEmail.sender_email ?? ''}</p>
                            </div>
                            <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0 mt-1">
                              {formatRelativeTime(selectedEmail.timestamp)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-foreground">{selectedEmail.subject ?? 'No Subject'}</h2>
                        {selectedEmail.category && (
                          <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 h-5 font-medium', getCategoryStyle(selectedEmail.category))}>
                            {selectedEmail.category}
                          </Badge>
                        )}
                        {selectedEmail.is_unread && (
                          <Badge className="text-[10px] px-1.5 py-0 h-5 bg-blue-500 text-white font-medium">Unread</Badge>
                        )}
                      </div>
                    </CardHeader>
                    <Separator className="bg-slate-200/40" />
                    <CardContent className="pt-4 pb-5">
                      <div className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">
                        {selectedEmail.snippet ?? ''}
                      </div>
                      <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                        <span>Thread: {selectedEmail.thread_id ?? 'N/A'}</span>
                        <span className="text-slate-300">|</span>
                        <span>Message: {selectedEmail.message_id ?? 'N/A'}</span>
                      </div>
                    </CardContent>
                    <CardFooter className="pt-0 pb-4">
                      <Button
                        onClick={generateReply}
                        disabled={generatingReply}
                        className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-md shadow-blue-500/20 transition-all duration-200"
                      >
                        {generatingReply ? (
                          <>
                            <HiOutlineRefresh className="h-4 w-4 mr-2 animate-spin" />
                            Drafting reply...
                          </>
                        ) : (
                          <>
                            <HiOutlineReply className="h-4 w-4 mr-2" />
                            Generate Reply
                          </>
                        )}
                      </Button>
                    </CardFooter>
                  </Card>

                  {/* ── Reply Generation Error ──────────────── */}
                  {replyError && (
                    <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200">
                      <HiOutlineExclamation className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-red-800">Failed to generate reply</p>
                        <p className="text-xs text-red-600 mt-0.5">{replyError}</p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={generateReply} className="shrink-0 text-red-700 hover:bg-red-100">
                        Retry
                      </Button>
                    </div>
                  )}

                  {/* ── Generating Skeleton ─────────────────── */}
                  {generatingReply && (
                    <Card className="backdrop-blur-[16px] bg-white/75 border border-white/20 shadow-lg rounded-2xl overflow-hidden">
                      <CardContent className="py-8">
                        <div className="flex flex-col items-center justify-center">
                          <div className="h-10 w-10 rounded-full border-2 border-blue-500 border-t-transparent animate-spin mb-4" />
                          <p className="text-sm font-medium text-foreground mb-1">Drafting your reply...</p>
                          <p className="text-xs text-muted-foreground">Analyzing email context and composing response</p>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* ── Draft Reply Section ─────────────────── */}
                  {draftData && !generatingReply && (
                    <Card className="backdrop-blur-[16px] bg-white/75 border border-white/20 shadow-lg rounded-2xl overflow-hidden">
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-sm font-semibold flex items-center gap-2">
                            <HiOutlineReply className="h-4 w-4 text-blue-600" />
                            Draft Reply
                          </CardTitle>
                          <div className="flex items-center gap-2 flex-wrap justify-end">
                            {draftData.email_type && (
                              <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 h-5 font-medium', getCategoryStyle(draftData.email_type))}>
                                {draftData.email_type}
                              </Badge>
                            )}
                            {draftData.tone_used && (
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5 font-medium">
                                {draftData.tone_used}
                              </Badge>
                            )}
                          </div>
                        </div>
                        {draftData.reply_subject && (
                          <p className="text-xs text-muted-foreground mt-1">
                            Subject: {draftData.reply_subject}
                          </p>
                        )}
                      </CardHeader>
                      <Separator className="bg-slate-200/40" />
                      <CardContent className="pt-4 space-y-4">
                        {/* Analysis Summary */}
                        {draftData.analysis_summary && (
                          <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-100">
                            <p className="text-[10px] font-semibold text-blue-700 uppercase tracking-wider mb-1">Analysis</p>
                            <div className="text-xs text-blue-800 leading-relaxed">
                              {renderMarkdown(draftData.analysis_summary)}
                            </div>
                          </div>
                        )}

                        {/* Key Points Addressed */}
                        {Array.isArray(draftData?.key_points_addressed) && draftData.key_points_addressed.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Key Points Addressed</p>
                            <div className="space-y-1.5">
                              {draftData.key_points_addressed.map((point, idx) => (
                                <div key={idx} className="flex items-start gap-2">
                                  <HiOutlineCheck className="h-3.5 w-3.5 text-green-500 shrink-0 mt-0.5" />
                                  <span className="text-xs text-foreground/80">{point}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Editable Draft */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Your Reply</p>
                            <span className="text-[10px] text-muted-foreground">{editedWordCount} words</span>
                          </div>
                          <Textarea
                            value={editedDraft}
                            onChange={(e) => handleDraftEdit(e.target.value)}
                            rows={8}
                            className="text-sm bg-white/80 border-slate-200 rounded-xl resize-y leading-relaxed"
                          />
                        </div>

                        {/* Send Status */}
                        {sendStatus === 'success' && (
                          <div className="flex items-center gap-2 p-3 rounded-xl bg-green-50 border border-green-200">
                            <HiOutlineCheck className="h-5 w-5 text-green-600 shrink-0" />
                            <p className="text-sm font-medium text-green-800">{sendMessage}</p>
                          </div>
                        )}
                        {sendStatus === 'error' && (
                          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200">
                            <HiOutlineExclamation className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-red-800">Failed to send reply</p>
                              <p className="text-xs text-red-600 mt-0.5">{sendMessage}</p>
                            </div>
                          </div>
                        )}
                      </CardContent>
                      <Separator className="bg-slate-200/40" />
                      <CardFooter className="pt-4 pb-4 flex items-center gap-3">
                        <Button
                          onClick={sendReply}
                          disabled={sendingReply || !editedDraft.trim() || sendStatus === 'success'}
                          className="rounded-xl bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 shadow-md shadow-green-500/20 transition-all duration-200"
                        >
                          {sendingReply ? (
                            <>
                              <HiOutlineRefresh className="h-4 w-4 mr-2 animate-spin" />
                              Sending...
                            </>
                          ) : (
                            <>
                              <HiOutlinePaperAirplane className="h-4 w-4 mr-2" />
                              Send Reply
                            </>
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={discardDraft}
                          disabled={sendingReply}
                          className="rounded-xl border-slate-200"
                        >
                          <HiOutlineTrash className="h-4 w-4 mr-2" />
                          Discard
                        </Button>
                        <div className="flex-1" />
                        <p className="text-[10px] text-muted-foreground hidden sm:block">
                          Replying to {draftData.sender_name ?? selectedEmail.sender_name} ({draftData.sender_email ?? selectedEmail.sender_email})
                        </p>
                      </CardFooter>
                    </Card>
                  )}
                </div>
              </ScrollArea>
            )}
          </main>
        </div>
      </div>
    </ErrorBoundary>
  )
}
