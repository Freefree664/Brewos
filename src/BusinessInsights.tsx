import type { CSSProperties } from 'react'
import { useMemo } from 'react'
import { Activity, ArrowDownRight, ArrowUpRight, Clock3, Lightbulb, Sparkles, Star, Users, Wallet } from 'lucide-react'

type InsightOrder = {
  id: string
  order_number: number
  status: string
  order_type: string
  total_paise: number
  created_at: string
  order_items: Array<{ item_name_snapshot: string; quantity: number }>
}

type Props = {
  orders: InsightOrder[]
  loyaltyCount: number
  staffCount: number
  branchName: string
}

const money = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })
const card: CSSProperties = { border: '1px solid #e7e5e4', borderRadius: 14, padding: 15, background: '#fff' }
const muted: CSSProperties = { color: '#78716c', fontSize: 11, lineHeight: 1.55 }

export default function BusinessInsights({ orders, loyaltyCount, staffCount, branchName }: Props) {
  const report = useMemo(() => {
    const now = Date.now()
    const day = 86400000
    const currentStart = now - 30 * day
    const previousStart = now - 60 * day
    const recent = orders.filter(order => new Date(order.created_at).getTime() >= currentStart)
    const previous = orders.filter(order => {
      const time = new Date(order.created_at).getTime()
      return time >= previousStart && time < currentStart
    })
    const completed = recent.filter(order => order.status === 'completed')
    const previousCompleted = previous.filter(order => order.status === 'completed')
    const revenue = completed.reduce((sum, order) => sum + Number(order.total_paise || 0), 0)
    const previousRevenue = previousCompleted.reduce((sum, order) => sum + Number(order.total_paise || 0), 0)
    const active = orders.filter(order => !['completed', 'cancelled'].includes(order.status))
    const delayed = active.filter(order => now - new Date(order.created_at).getTime() > 15 * 60000)
    const itemCounts = new Map<string, number>()
    const hourCounts = Array.from({ length: 24 }, () => 0)
    for (const order of recent) {
      hourCounts[new Date(order.created_at).getHours()] += 1
      for (const item of order.order_items || []) {
        itemCounts.set(item.item_name_snapshot, (itemCounts.get(item.item_name_snapshot) || 0) + Number(item.quantity || 0))
      }
    }
    const topItems = [...itemCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
    const peakHour = hourCounts.reduce((best, count, hour) => count > hourCounts[best] ? hour : best, 0)
    const change = previousRevenue > 0 ? ((revenue - previousRevenue) / previousRevenue) * 100 : null
    return { recent, completed, revenue, previousRevenue, change, active, delayed, topItems, peakHour, peakCount: hourCounts[peakHour] }
  }, [orders])

  const suggestions = useMemo(() => {
    const items: Array<{ title: string; detail: string; tone: 'amber' | 'green' | 'blue' }> = []
    if (report.delayed.length) items.push({
      title: report.delayed.length + ' orders may need attention',
      detail: 'These orders have been active for more than 15 minutes. Check the kitchen queue and update customers with an accurate status.',
      tone: 'amber'
    })
    if (report.topItems[0]) items.push({
      title: 'Give your bestseller more visibility',
      detail: report.topItems[0][0] + ' is the most ordered item in this 30-day sample (' + report.topItems[0][1] + ' units). Consider featuring it on your menu.',
      tone: 'green'
    })
    if (report.change !== null) items.push({
      title: report.change >= 0 ? 'Revenue is trending up' : 'Revenue needs a closer look',
      detail: 'Completed-order value changed ' + Math.abs(report.change).toFixed(1) + '% compared with the previous 30-day period. Compare offers, opening hours and menu availability.',
      tone: report.change >= 0 ? 'green' : 'amber'
    })
    else items.push({
      title: 'Build a useful sales baseline',
      detail: 'More completed orders from two full periods will make revenue comparisons more meaningful.',
      tone: 'blue'
    })
    if (report.peakCount > 0) items.push({
      title: 'Plan staffing around your busiest hour',
      detail: 'The busiest recorded hour is around ' + String(report.peakHour).padStart(2, '0') + ':00. Compare this with your rota before changing shifts.',
      tone: 'blue'
    })
    if (!items.length) items.push({
      title: 'Your insight centre is ready',
      detail: 'As this branch receives orders, Rivantoq will surface practical operational patterns here.',
      tone: 'blue'
    })
    return items
  }, [report])

  const stats = [
    { label: 'Completed-order value', value: money(report.revenue), note: 'Last 30 days', icon: Wallet },
    { label: 'Completed orders', value: String(report.completed.length), note: 'Last 30 days', icon: Activity },
    { label: 'Orders needing attention', value: String(report.delayed.length), note: 'Active for over 15 minutes', icon: Clock3 },
    { label: 'Loyalty customers', value: String(loyaltyCount), note: 'Registered in this café', icon: Star }
  ]

  return <div style={{ marginTop: 18, display: 'grid', gap: 14 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <div><div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#047857', fontSize: 10, fontWeight: 800, letterSpacing: 1.2 }}><Sparkles size={14}/> RIVANTOQ BUSINESS INTELLIGENCE</div><h3 style={{ margin: '5px 0', fontSize: 18 }}>A clearer view of your business</h3><p style={{ ...muted, margin: 0 }}>{branchName} · Based on the latest orders currently loaded for this branch.</p></div>
      <span style={{ fontSize: 10, padding: '7px 10px', borderRadius: 99, background: '#ecfdf5', color: '#047857', fontWeight: 800 }}>LIVE DATA · RULE-BASED INSIGHTS</span>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(155px,1fr))', gap: 10 }}>
      {stats.map(({ label, value, note, icon: Icon }) => <article key={label} style={card}><div style={{ display: 'flex', justifyContent: 'space-between', color: '#78716c', fontSize: 11 }}><span>{label}</span><Icon size={16} color="#059669"/></div><b style={{ display: 'block', fontSize: 25, marginTop: 9, color: '#292524' }}>{value}</b><small style={muted}>{note}</small></article>)}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(250px,1fr))', gap: 12 }}>
      <section style={card}>
        <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Revenue comparison</h4>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><b style={{ fontSize: 25 }}>{money(report.revenue)}</b>{report.change !== null && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: report.change >= 0 ? '#047857' : '#b91c1c', fontSize: 11, fontWeight: 800 }}>{report.change >= 0 ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {Math.abs(report.change).toFixed(1)}%</span>}</div>
        <p style={muted}>Compared with {report.previousRevenue ? money(report.previousRevenue) + ' in the previous 30 days.' : 'the previous 30-day period, which has no completed-order value yet.'} Revenue means completed order value, not verified payment settlement.</p>
      </section>
      <section style={card}>
        <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Most ordered dishes</h4>
        {report.topItems.map(([name, count], index) => <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid #f5f5f4', fontSize: 11 }}><span style={{ width: 21, height: 21, display: 'grid', placeItems: 'center', borderRadius: 7, background: '#ecfdf5', color: '#047857', fontWeight: 800 }}>{index + 1}</span><span style={{ flex: 1 }}>{name}</span><b>{count}</b></div>)}
        {!report.topItems.length && <p style={muted}>No item-level order data in this period yet.</p>}
      </section>
    </div>
    <section style={{ ...card, background: 'linear-gradient(135deg,#f0fdf4,#ffffff 62%,#fffbeb)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}><Lightbulb size={17} color="#047857"/><h4 style={{ margin: 0, fontSize: 14 }}>Recommended next actions</h4></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 9 }}>
        {suggestions.map((suggestion, index) => <article key={suggestion.title} style={{ padding: 12, borderRadius: 11, border: '1px solid ' + (suggestion.tone === 'amber' ? '#fcd34d' : suggestion.tone === 'green' ? '#bbf7d0' : '#bfdbfe'), background: '#ffffffd9' }}><small style={{ color: '#78716c', fontWeight: 800 }}>ACTION {index + 1}</small><b style={{ display: 'block', fontSize: 12, margin: '5px 0' }}>{suggestion.title}</b><p style={{ ...muted, margin: 0 }}>{suggestion.detail}</p></article>)}
      </div>
    </section>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 12, borderRadius: 11, background: '#f8fafc', color: '#475569', fontSize: 10 }}><Users size={15}/>{staffCount} staff profiles · {report.active.length} active orders · Insights are calculated from available records, not generated by an external AI model.</div>
  </div>
}
