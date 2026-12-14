// ChatGPT などの AI に貼り付けて相談するための、記録のまとめ（文章）を作る

import type { Game } from '../store/game'
import type { Gym } from '../store/gym'
import { addDays, formatJa, weekday } from './date'
import { attackPct, challengesByDate, dayVerdict, weeklyStats } from './game'
import { WEEKDAY_JA, conditionLabel, setText, targetLabel, weekDates, weeklyWeights, workingSets } from './gym'
import { TASK_BOXES } from './defaults'

export type AiPurpose = 'today' | 'week' | 'gym' | 'free'

export interface AiOptions {
  purpose: AiPurpose
  vision: boolean
  today: boolean
  week: boolean
  gym: boolean
  /** 体重（初期値はオフ） */
  weight: boolean
}

export const AI_PURPOSES: { id: AiPurpose; label: string; ask: string }[] = [
  { id: 'today', label: '今日の作戦', ask: '今日やることの優先順位と、最初の一歩を具体的に提案してください。' },
  { id: 'week', label: '週の振り返り', ask: '今週の振り返りをして、良かった点・改善点・来週の作戦をそれぞれ3つずつ出してください。' },
  { id: 'gym', label: '筋トレの相談', ask: '筋トレの記録を見て、次回のトレーニングで意識することを教えてください。痛みの記録があれば無理をしない方向で。医学的な診断はしないでください。' },
  { id: 'free', label: '自由に相談', ask: '相談したいことは、このあとに書きます。' },
]

export const DEFAULT_AI_OPTIONS: AiOptions = { purpose: 'today', vision: true, today: true, week: true, gym: true, weight: false }

const QUEST_STATE = (q: { done: boolean; started?: boolean }) => (q.done ? '達成' : q.started ? '着手' : '未着手')

function hm(min: number) {
  return min >= 60 ? `${Math.floor(min / 60)}時間${min % 60 ? `${min % 60}分` : ''}` : `${min}分`
}

/** AI に渡す文章（Markdown）。人脈（他人の名前）は入れない */
export function buildAiSummary(g: Game, gym: Gym, o: AiOptions) {
  const out: string[] = []
  const purpose = AI_PURPOSES.find((p) => p.id === o.purpose) ?? AI_PURPOSES[0]
  out.push(`# 私の記録（LIFE RANKED・${formatJa(g.today)}時点）`)
  out.push('')
  out.push(`あなたは私の伴走コーチです。以下は私の人生管理アプリの記録です。${purpose.ask}`)
  out.push('ゲームのルール：クエスト（1日最大3つ）や挑戦で XP が増え、ランクが上がる。「攻め」は目標に近づく行動、「守り」はこなすだけの業務。')

  if (o.vision) {
    const lines: string[] = []
    if (g.vision?.mission) lines.push(`- ミッション：${g.vision.mission}`)
    if (g.vision?.dailyRule) lines.push(`- 毎日の行動指針：${g.vision.dailyRule}`)
    const main = g.goals.filter((x) => x.level === 'main' && !x.done)
    for (const m of main.slice(0, 5)) {
      const mids = g.goals.filter((x) => x.parentId === m.id && !x.done).map((x) => x.title)
      lines.push(`- 大目標：${m.title}${mids.length ? `（中目標：${mids.slice(0, 3).join('／')}）` : ''}`)
    }
    if (lines.length) out.push('', '## 人生の目標', ...lines)
  }

  out.push('', '## ランク')
  out.push(`- ${g.rank.fullName}（総XP ${g.total.toLocaleString()}）・連続 ${g.streak}日・モード ${g.mode.name}`)
  if (g.rank.next) out.push(`- 次の ${g.rank.next.name} まで ${g.rank.promotion ? '昇格条件のクリアが必要' : `あと ${g.rank.next.xpNeeded.toLocaleString()} XP`}`)

  if (o.today) {
    out.push('', `## 今日（${formatJa(g.today)}）`)
    if (g.isRestDay) out.push('- 休息日')
    out.push(g.todayQuests.length
      ? `- クエスト：${g.todayQuests.map((q, i) => `${'ABC'[i]}「${q.title}」${QUEST_STATE(q)}${q.kind === 'challenge' ? '（挑戦）' : ''}`).join('、')}`
      : '- クエスト：まだ決めていない')
    const s = g.todayStat
    const pct = attackPct(s)
    out.push(`- 攻め ${hm(s.attackMin)}・守り ${hm(s.defenseMin)}${pct !== null ? `（攻め率 ${pct}%・目標 ${g.config.attackTargetPct}%）` : ''}・今日の挑戦 ${g.challenges.today}回（昨日 ${g.challenges.yesterday}回）`)
    const boxes = TASK_BOXES.map(({ box, ja }) => {
      const open = g.taskBoard[box].filter((t) => !t.done).map((t) => t.title)
      return open.length ? `${ja}：${open.slice(0, 6).join('、')}${open.length > 6 ? ` ほか${open.length - 6}件` : ''}` : ''
    }).filter(Boolean)
    if (boxes.length) out.push(`- タスク（4マス）：${boxes.join(' ／ ')}`)
    out.push(g.tomorrowQuests.length
      ? `- 明日のクエスト：${g.tomorrowQuests.map((q) => q.title).join('、')}`
      : '- 明日のクエスト：まだ書いていない')
    const wg = g.periods.week.goals
    if (wg.length) out.push(`- 今週の目標：${wg.map((p) => `${p.title}${p.done ? '（達成）' : ''}`).join('、')}`)
    const mg = g.periods.month.goals
    if (mg.length) out.push(`- 今月の目標：${mg.map((p) => `${p.title}${p.done ? '（達成）' : ''}`).join('、')}`)
  }

  if (o.week) {
    const w = weeklyStats(g.today, 1, g.entries, g.quests, g.activities)[0]
    const pct = attackPct(w)
    const ch = challengesByDate(g.quests, g.challengeLogs)
    const days = weekDates(g.today).filter((d) => d <= g.today).map((d) => {
      const qs = g.quests.filter((q) => q.date === d)
      const v = dayVerdict(qs, ch.get(d) ?? 0, g.restDates.has(d))
      return `${WEEKDAY_JA[weekday(d)]} ${v}`
    })
    out.push('', `## 今週（${formatJa(w.start)}〜${formatJa(addDays(w.start, 6))}）`)
    out.push(`- 獲得XP ${w.gain + w.loss >= 0 ? '+' : ''}${w.gain + w.loss}・クエスト達成 ${w.questsDone}/${w.questsSet}・攻め ${hm(w.attackMin)}${pct !== null ? `（攻め率 ${pct}%）` : ''}`)
    out.push(`- 日ごとの結果：${days.join('、')}`)
    const reviews = g.reviews.filter((r) => r.date >= w.start && r.comment).slice(0, 4)
    if (reviews.length) out.push(`- 振り返りのメモ：${reviews.map((r) => `${formatJa(r.date)}「${r.comment}」`).join('、')}`)
  }

  if (o.gym) {
    const t = gym.todayInfo
    out.push('', '## 筋トレ')
    out.push(`- 今週：完了 ${gym.week.done}回・一部実施 ${gym.week.partial}回 / 予定 ${gym.week.planned}回`)
    out.push(`- 今日：${t.menu ? `${t.menu.name}（目安${t.menu.minutes}分）` : '休養日'}${gym.next ? `・次回 ${formatJa(gym.next.date)} ${gym.next.menu.name}` : ''}`)
    if (gym.intro) out.push('- 導入期間中（各種目2セット・余力を残す）')
    if (o.purpose === 'gym' && t.menu) {
      out.push(`- 今日のメニュー：${t.menu.exercises.map((e) => `${e.name} ${targetLabel(e)}`).join('、')}`)
    }
    const recent = gym.sessions.filter((s) => s.status === 'done' || s.status === 'partial').slice(-3).reverse()
    for (const s of recent) {
      const ex = s.exercises
        .map((e) => {
          const sets = workingSets(e)
          if (!sets.length) return ''
          const pain = e.pain?.trim() ? `【痛み：${e.pain.trim()}】` : ''
          return `${e.name}（${conditionLabel(e)}）${sets.map((x) => setText(e, x).replace(/^自重 × /, '')).join(' / ')}${pain}`
        })
        .filter(Boolean)
      out.push(`- ${formatJa(s.date)} ${s.menuName}（${s.status === 'done' ? '完了' : '一部実施'}）：${ex.join('、') || '記録なし'}`)
    }
    if (!recent.length) out.push('- まだ記録はない')
  }

  if (o.weight) {
    const ws = weeklyWeights(gym.weights, gym.today, 4).filter((w) => w.avg !== null)
    if (ws.length) {
      out.push('', '## 体重（週の平均）')
      out.push(`- ${ws.map((w) => `${formatJa(w.start)}の週 ${w.avg}kg`).join('、')}`)
    }
  }

  if (o.purpose === 'free') out.push('', '## 相談したいこと', '')
  return out.join('\n')
}
