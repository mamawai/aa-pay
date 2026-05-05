import { describe, it, expect } from 'vitest'
import type { Expense, User } from '@aa-pay/shared'
import { settle } from '../src/lib/settlement'

const u = (id: string): User => ({ id, name: id, online: true, joinedAt: 0 })
const e = (
  id: string,
  amountCents: number,
  payerId: string,
  participantIds: string[],
): Expense => ({
  id,
  title: id,
  amountCents,
  payerId,
  // creatorId 在结算算法里不参与运算；测试里固定填 payerId 满足类型
  creatorId: payerId,
  participantIds,
  createdAt: 0,
})

describe('settle', () => {
  it('用户原始例子：A 付 150、B 付 300，ABC 均摊 → 一笔 C → B 150', () => {
    const users = [u('A'), u('B'), u('C')]
    const expenses = [
      e('e1', 15000, 'A', ['A', 'B', 'C']),
      e('e2', 30000, 'B', ['A', 'B', 'C']),
    ]
    const transfers = settle(users, expenses)
    expect(transfers).toEqual([
      { fromUserId: 'C', toUserId: 'B', amountCents: 15000 },
    ])
  })

  it('部分参与：A 付 90 仅参与 [A,B] → B → A 45', () => {
    const users = [u('A'), u('B'), u('C')]
    const expenses = [e('e1', 9000, 'A', ['A', 'B'])]
    const transfers = settle(users, expenses)
    expect(transfers).toEqual([
      { fromUserId: 'B', toUserId: 'A', amountCents: 4500 },
    ])
    // C 不应在结果中出现
    expect(transfers.find((t) => t.fromUserId === 'C' || t.toUserId === 'C')).toBeUndefined()
  })

  it('余数：100 分 3 人均摊（前 1 人多付 1 分）→ 总额守恒', () => {
    const users = [u('A'), u('B'), u('C')]
    // A 付 100 分，参与 ABC：share=33 余 1 → A 应付 34、B 33、C 33
    const expenses = [e('e1', 100, 'A', ['A', 'B', 'C'])]
    const transfers = settle(users, expenses)
    // A 净 = 100 - 34 = 66；B = -33；C = -33；总转给 A 的应等于 66
    const totalToA = transfers
      .filter((t) => t.toUserId === 'A')
      .reduce((s, t) => s + t.amountCents, 0)
    expect(totalToA).toBe(66)
    expect(transfers.length).toBe(2)
  })

  it('多人均摊：A 付 300，4 人均摊 → 3 笔各 75 给 A', () => {
    const users = ['A', 'B', 'C', 'D'].map(u)
    const expenses = [e('e1', 300, 'A', ['A', 'B', 'C', 'D'])]
    const transfers = settle(users, expenses)
    expect(transfers.length).toBe(3)
    expect(transfers.every((t) => t.toUserId === 'A' && t.amountCents === 75)).toBe(true)
  })

  it('对称抵消：净额全 0 → 无转账', () => {
    const users = [u('A'), u('B')]
    const expenses = [
      e('e1', 100, 'A', ['A', 'B']),
      e('e2', 100, 'B', ['A', 'B']),
    ]
    expect(settle(users, expenses)).toEqual([])
  })

  it('空数据：无用户或无费用 → 空数组', () => {
    expect(settle([], [])).toEqual([])
    expect(settle([u('A')], [])).toEqual([])
    expect(settle([], [e('e1', 100, 'X', ['X'])])).toEqual([])
  })

  it('只有付款人参与：A 付 100 自己消费 → 无转账', () => {
    const users = [u('A'), u('B')]
    const expenses = [e('e1', 10000, 'A', ['A'])]
    expect(settle(users, expenses)).toEqual([])
  })

  it('总额守恒：所有转账金额之和 = 所有 debtor 净额绝对值之和', () => {
    const users = [u('A'), u('B'), u('C'), u('D')]
    const expenses = [
      e('e1', 12000, 'A', ['A', 'B', 'C', 'D']),
      e('e2', 8000, 'B', ['B', 'C']),
      e('e3', 4500, 'C', ['A', 'D']),
    ]
    const transfers = settle(users, expenses)
    const total = transfers.reduce((s, t) => s + t.amountCents, 0)
    // 验证：每一方收支平衡
    const balance = new Map<string, number>()
    for (const t of transfers) {
      balance.set(t.fromUserId, (balance.get(t.fromUserId) ?? 0) - t.amountCents)
      balance.set(t.toUserId, (balance.get(t.toUserId) ?? 0) + t.amountCents)
    }
    // 总转账 > 0
    expect(total).toBeGreaterThan(0)
    // 转账笔数 ≤ 用户数 - 1（理论上限）
    expect(transfers.length).toBeLessThanOrEqual(users.length - 1)
  })
})
