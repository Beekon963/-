import { describe, expect, it } from 'vitest'
import { deriveGame } from '../store/game'
import { deriveGym } from '../store/gym'
import { DEFAULT_AI_OPTIONS, buildAiSummary } from './aiSummary'
import type { Rec } from './types'

const rec = (id: string, type: Rec['type'], data: object): Rec => ({ id, type, data, updatedAt: 1 } as Rec)

// 日本時間 2026-12-14(月) 21:00（端末の時刻でも 12/14）
const now = new Date('2026-12-14T12:00:00Z')
const records: Record<string, Rec> = Object.fromEntries([
  rec('profile', 'profile', { startDate: '2026-12-01', planSince: '2026-12-01' }),
  rec('vision', 'vision', { mission: '挑戦回数で人生を変える', values: [], milestones: [] }),
  rec('q1', 'quest', { date: '2026-12-14', title: '提案書を送る', stars: 2, xp: 40, done: true, createdAt: 1 }),
  rec('t1', 'task', { title: '日報', box: 'now', done: false, xp: 0, order: 1, createdAt: 1 }),
  rec('p1', 'person', { name: '山田太郎', category: '取引先', alertDays: 30, createdAt: 1 }),
  rec('bw', 'bodyWeight', { date: '2026-12-14', kg: 68.4, createdAt: 1 }),
  rec('s1', 'gymSession', {
    date: '2026-12-14', menuId: 'upper-a', menuName: '上半身A', minutes: 60, status: 'partial', intro: true, startedAt: 1,
    exercises: [{
      exId: 'e', key: 'チェストプレス', name: 'チェストプレス', kind: 'reps', load: 'machine', group: 'chest',
      targetMin: 8, targetMax: 12, plannedSets: 2, restSec: 120, pain: '右肩',
      sets: [{ weight: 40, reps: 10, done: true }, { weight: 40, reps: 12, done: false }],
    }],
  }),
].map((r) => [r.id, r]))

describe('AI summary', () => {
  const g = deriveGame(records, now)
  const gym = deriveGym(records, now)

  it('includes goals, today, the week and finished sets only', () => {
    const text = buildAiSummary(g, gym, DEFAULT_AI_OPTIONS)
    expect(text).toContain('挑戦回数で人生を変える')
    expect(text).toContain('A「提案書を送る」達成')
    expect(text).toContain('今すぐ：日報')
    expect(text).toContain('今週：完了 0回・一部実施 1回 / 予定 4回')
    expect(text).toContain('40kg × 10回')
    expect(text).not.toContain('40kg × 12回')
    expect(text).toContain('【痛み：右肩】')
  })

  it('leaves out body weight unless chosen and never includes contacts', () => {
    expect(buildAiSummary(g, gym, DEFAULT_AI_OPTIONS)).not.toContain('68.4')
    const all = buildAiSummary(g, gym, { ...DEFAULT_AI_OPTIONS, weight: true })
    expect(all).toContain('68.4kg')
    expect(all).not.toContain('山田太郎')
  })

  it('drops sections that are switched off', () => {
    const text = buildAiSummary(g, gym, { purpose: 'free', vision: false, today: false, week: false, gym: false, weight: false })
    expect(text).not.toContain('## 筋トレ')
    expect(text).not.toContain('## 今日')
    expect(text).toContain('## 相談したいこと')
  })
})
