import { useMemo, useRef, useState } from 'react'
import { AI_PURPOSES, DEFAULT_AI_OPTIONS, buildAiSummary, type AiOptions } from '../lib/aiSummary'
import type { Game } from '../store/game'
import { useGym } from '../store/gym'
import { IconCopy } from './Icons'
import { Sheet } from './Sheet'

const KEY = 'lr-ai-options'

function loadOptions(): AiOptions {
  try {
    return { ...DEFAULT_AI_OPTIONS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AiOptions>) }
  } catch {
    return DEFAULT_AI_OPTIONS
  }
}

const PARTS: { key: Exclude<keyof AiOptions, 'purpose'>; label: string }[] = [
  { key: 'vision', label: '人生の目標' },
  { key: 'today', label: '今日・明日' },
  { key: 'week', label: '今週の戦績' },
  { key: 'gym', label: '筋トレ' },
  { key: 'weight', label: '体重' },
]

/** ホーム：記録をまとめて ChatGPT などに貼り付けて相談する */
export function AiCopyCard({ g }: { g: Game }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="sec">
      <div className="sec-h"><span className="en">AI COACH</span><span className="ja">AIに相談</span></div>
      <button className="review-card" onClick={() => setOpen(true)}>
        <div style={{ minWidth: 0 }}>
          <div className="t">記録をまとめてコピー</div>
          <div className="s">ChatGPT や Claude に貼り付けて、作戦や振り返りを相談</div>
        </div>
        <span className="go">COPY ›</span>
      </button>
      <AiCopySheet g={g} open={open} onClose={() => setOpen(false)} />
    </section>
  )
}

function AiCopySheet({ g, open, onClose }: { g: Game; open: boolean; onClose: () => void }) {
  const gym = useGym()
  const [opts, setOpts] = useState<AiOptions>(loadOptions)
  const [msg, setMsg] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const text = useMemo(() => (open ? buildAiSummary(g, gym, opts) : ''), [open, g, gym, opts])

  const change = (next: AiOptions) => {
    setOpts(next)
    setMsg('')
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* 覚えておけなくても使える */
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // クリップボードが使えない端末では、選んでコピーする
      area.current?.select()
      if (!document.execCommand('copy')) {
        setMsg('コピーできませんでした。下の文章を長押しで選んでコピーしてください')
        return
      }
    }
    setMsg('コピーしました。ChatGPT や Claude に貼り付けてください')
  }

  const canShare = typeof navigator !== 'undefined' && 'share' in navigator

  return (
    <Sheet open={open} onClose={onClose} en="AI COACH" ja="AIに相談">
      <div className="field">
        <label>相談したいこと</label>
        <div className="chips">
          {AI_PURPOSES.map((p) => (
            <button key={p.id} className={`chip${opts.purpose === p.id ? ' on' : ''}`} onClick={() => change({ ...opts, purpose: p.id })}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label>入れる内容</label>
        <div className="chips">
          {PARTS.map(({ key, label }) => (
            <button key={key} className={`chip${opts[key] ? ' on' : ''}`} aria-pressed={opts[key]} onClick={() => change({ ...opts, [key]: !opts[key] })}>
              {label}
            </button>
          ))}
        </div>
        <div className="help">人脈（人の名前）は入りません。体重は選んだときだけ入ります。貼り付けた内容は、その AI サービスに送られます。</div>
      </div>
      <textarea ref={area} className="input ai-preview" readOnly value={text} aria-label="コピーする文章" />
      <div className="ai-btns">
        <button className="btn" onClick={() => void copy()}><IconCopy size={16} /> コピー</button>
        {canShare && (
          <button className="btn ghost" onClick={() => void navigator.share({ text }).catch(() => {})}>共有（アプリに送る）</button>
        )}
      </div>
      {msg && <div className="ok-msg">{msg}</div>}
      <div className="ai-links">
        <a className="btn-sm" href="https://chatgpt.com/" target="_blank" rel="noreferrer">ChatGPT を開く</a>
        <a className="btn-sm" href="https://claude.ai/new" target="_blank" rel="noreferrer">Claude を開く</a>
      </div>
    </Sheet>
  )
}
