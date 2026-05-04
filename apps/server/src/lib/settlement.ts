import type { Expense, Transfer, User } from '@aa-pay/shared'

// 债务简化（Debt Simplification）：把多人多笔费用化简成最少的转账笔数
//
// 算法步骤：
// 1. 算每个人的净额 = 实付总额 - 应付总额
//    - 实付：本人作为 payerId 时拿到的整笔金额
//    - 应付：在 expense.participantIds 中时按人头均摊（含余数补偿）
// 2. 净额 > 0 说明被欠（creditor），< 0 说明欠钱（debtor），= 0 不参与转账
// 3. 贪心匹配：每轮把最大的 debtor ↔ 最大的 creditor 配对，转账 min(两边)，
//    某方归零则出列；直到两侧都空
//
// 余数处理：金额按整数（分）参与计算，份额无法整除时余数依次分给前 r 个参与者，
// 保证总和守恒（不会出现 0.01 元误差）。
export function settle(users: User[], expenses: Expense[]): Transfer[] {
  if (users.length === 0 || expenses.length === 0) return []

  // 用 user.id 作为 key 计算净额；用户列表保证 key 完整（防止已退场用户被忽略）
  const netByUser = new Map<string, number>()
  for (const u of users) netByUser.set(u.id, 0)

  for (const exp of expenses) {
    const n = exp.participantIds.length
    if (n === 0) continue

    // 实付：付款人的净额加上整笔金额
    if (netByUser.has(exp.payerId)) {
      netByUser.set(exp.payerId, (netByUser.get(exp.payerId) ?? 0) + exp.amountCents)
    }

    // 应付：参与者均摊；余数 r 分给前 r 个（保证总和等于原金额）
    const share = Math.floor(exp.amountCents / n)
    const remainder = exp.amountCents - share * n
    for (let i = 0; i < n; i++) {
      const pid = exp.participantIds[i]!
      if (!netByUser.has(pid)) continue
      const owe = share + (i < remainder ? 1 : 0)
      netByUser.set(pid, (netByUser.get(pid) ?? 0) - owe)
    }
  }

  // 分桶：debtors / creditors
  const debtors: { id: string; amount: number }[] = []
  const creditors: { id: string; amount: number }[] = []
  for (const [id, net] of netByUser) {
    if (net < 0) debtors.push({ id, amount: -net })
    else if (net > 0) creditors.push({ id, amount: net })
  }

  // 贪心匹配
  const transfers: Transfer[] = []
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.amount - a.amount)
    creditors.sort((a, b) => b.amount - a.amount)
    const d = debtors[0]!
    const c = creditors[0]!
    const amount = Math.min(d.amount, c.amount)
    transfers.push({ fromUserId: d.id, toUserId: c.id, amountCents: amount })
    d.amount -= amount
    c.amount -= amount
    if (d.amount === 0) debtors.shift()
    if (c.amount === 0) creditors.shift()
  }

  return transfers
}
