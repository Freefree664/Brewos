import { useEffect, useMemo, useRef, useState } from 'react'
import { Activity, Bell, BellRing, Building2, Clock3, RefreshCw, TrendingUp, Utensils } from 'lucide-react'
import { supabase } from './lib/supabase'

type Branch = { id: string; name: string }
type OrderItem = { item_name_snapshot: string; quantity: number }
type CommandOrder = {
  id: string
  branch_id: string
  order_number: number
  status: string
  total_paise: number
  created_at: string
  order_items: OrderItem[]
}
type LiveAlert = { id: string; branch: string; number: number; created_at: string }

const money = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })
const cardStyle: React.CSSProperties = {
  border: '1px solid rgba(255,255,255,.9)',
  borderRadius: 16,
  padding: 16,
  background: 'linear-gradient(145deg,#fff,#f7fbf8)',
  boxShadow: '0 15px 32px rgba(8,71,43,.09), inset 0 1px 0 #fff'
}

export default function GlobalCommandCentre({ cafeId }: { cafeId: string }) {
  const [branches, setBranches] = useState<Branch[]>([])
  const [orders, setOrders] = useState<CommandOrder[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [permission, setPermission] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('unsupported')
  const [alerts, setAlerts] = useState<LiveAlert[]>([])
  const notificationsEnabled = useRef(false)

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(window.Notification.permission)
    }
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || !cafeId) {
      setBranches([])
      setOrders([])
      setLoading(false)
      return
    }

    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
      const [branchResult, orderResult] = await Promise.all([
        client.from('branches').select('id,name').eq('cafe_id', cafeId).eq('active', true).order('name'),
        client.from('orders')
          .select('id,branch_id,order_number,status,total_paise,created_at,order_items(item_name_snapshot,quantity)')
          .eq('cafe_id', cafeId)
          .gte('created_at', since)
          .order('created_at', { ascending: false })
          .limit(3000)
      ])
      if (!active) return
      if (branchResult.error || orderResult.error) {
        setError(branchResult.error?.message || orderResult.error?.message || 'Could not load branch activity.')
        setLoading(false)
        return
      }
      setBranches((branchResult.data || []) as Branch[])
      setOrders((orderResult.data || []) as unknown as CommandOrder[])
      setLoading(false)
    }

    void load()
    const channel = client.channel('Rivantoq-command-centre-' + cafeId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders', filter: 'cafe_id=eq.' + cafeId }, payload => {
        const order = payload.new as Partial<CommandOrder>
        if (!order.id || !order.branch_id) return
        const branchName = branchesRef.current.find(branch => branch.id === order.branch_id)?.name || 'Your restaurant'
        const nextAlert: LiveAlert = {
          id: order.id,
          branch: branchName,
          number: Number(order.order_number || 0),
          created_at: order.created_at || new Date().toISOString()
        }
        setAlerts(previous => [nextAlert, ...previous.filter(alert => alert.id !== nextAlert.id)].slice(0, 8))
        if (notificationsEnabled.current && 'Notification' in window && window.Notification.permission === 'granted') {
          void notifyNewOrder(nextAlert)
        }
        void load()
      })
      .subscribe()

    const interval = window.setInterval(() => void load(), 45000)
    return () => {
      active = false
      window.clearInterval(interval)
      void client.removeChannel(channel)
    }
  }, [cafeId])

  const branchesRef = useRef<Branch[]>([])
  useEffect(() => { branchesRef.current = branches }, [branches])

  async function notifyNewOrder(alert: LiveAlert) {
    const title = 'New Rivantoq order'
    const body = alert.branch + ' · Order #' + alert.number
    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration()
        if (registration) {
          await registration.showNotification(title, { body, tag: alert.id, icon: './rivantoq-mark.svg' })
          return
        }
      }
      new Notification(title, { body, tag: alert.id })
    } catch (notificationError) {
      console.warn('Rivantoq could not show a desktop alert.', notificationError)
    }
  }

  async function enableNotifications() {
    if (!('Notification' in window)) {
      setPermission('unsupported')
      return
    }
    const result = await window.Notification.requestPermission()
    setPermission(result)
    notificationsEnabled.current = result === 'granted'
    if (result === 'granted') {
      new Notification('Rivantoq alerts enabled', { body: 'New orders will be announced while this owner workspace is open.' })
    }
  }

  const summary = useMemo(() => {
    const now = Date.now()
    const currentStart = now - 30 * 24 * 60 * 60 * 1000
    const previousStart = now - 60 * 24 * 60 * 60 * 1000
    const current = orders.filter(order => new Date(order.created_at).getTime() >= currentStart)
    const previous = orders.filter(order => {
      const time = new Date(order.created_at).getTime()
      return time >= previousStart && time < currentStart
    })
    const completed = current.filter(order => order.status === 'completed')
    const previousCompleted = previous.filter(order => order.status === 'completed')
    const revenue = completed.reduce((sum, order) => sum + Number(order.total_paise || 0), 0)
    const previousRevenue = previousCompleted.reduce((sum, order) => sum + Number(order.total_paise || 0), 0)
    const active = current.filter(order => !['completed', 'cancelled'].includes(order.status))
    const delayed = active.filter(order => now - new Date(order.created_at).getTime() >= 15 * 60 * 1000)
    const branchRows = branches.map(branch => {
      const branchOrders = current.filter(order => order.branch_id === branch.id)
      const branchCompleted = branchOrders.filter(order => order.status === 'completed')
      return {
        ...branch,
        count: branchOrders.length,
        active: branchOrders.filter(order => !['completed', 'cancelled'].includes(order.status)).length,
        delayed: branchOrders.filter(order => !['completed', 'cancelled'].includes(order.status) && now - new Date(order.created_at).getTime() >= 15 * 60 * 1000).length,
        revenue: branchCompleted.reduce((sum, order) => sum + Number(order.total_paise || 0), 0)
      }
    }).sort((a, b) => b.revenue - a.revenue)
    const itemCounts = new Map<string, number>()
    for (const order of completed) {
      for (const item of order.order_items || []) {
        itemCounts.set(item.item_name_snapshot, (itemCounts.get(item.item_name_snapshot) || 0) + Number(item.quantity || 0))
      }
    }
    const topItems = [...itemCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
    const growth = previousRevenue > 0 ? ((revenue - previousRevenue) / previousRevenue) * 100 : null
    return { current, completed, revenue, active, delayed, branchRows, topItems, growth }
  }, [orders, branches])

  function exportReport() {
    const rows = [
      ['Branch', 'Orders (30 days)', 'Active orders', 'Delayed orders', 'Completed order value (INR)'],
      ...summary.branchRows.map(branch => [branch.name, String(branch.count), String(branch.active), String(branch.delayed), (branch.revenue / 100).toFixed(2)])
    ]
    const csv = rows.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'Rivantoq-branch-command-report.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const permissionLabel = permission === 'granted'
    ? 'Browser permission granted'
    : permission === 'denied'
      ? 'Browser alerts blocked in site settings'
      : permission === 'unsupported'
        ? 'Browser notifications unavailable'
        : 'Enable browser alerts'

  return <div style={{ marginTop: 18, display: 'grid', gap: 14, perspective: 1400 }}>
    <section style={{ ...cardStyle, background: 'linear-gradient(125deg,#102b22,#07583f 58%,#0f766e)', color: '#fff', transform: 'translateZ(12px)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10, letterSpacing: 1.5, fontWeight: 800, color: '#a7f3d0' }}><Building2 size={14}/> RIVANTOQ GLOBAL COMMAND CENTRE</div>
          <h3 style={{ fontSize: 21, margin: '7px 0 4px' }}>Every branch, one live view.</h3>
          <p style={{ fontSize: 11, color: '#d1fae5', margin: 0 }}>Compare branch activity, spot delays and monitor new orders across this restaurant group.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => void enableNotifications()} disabled={permission === 'denied' || permission === 'unsupported'} style={{ border: '1px solid #a7f3d0', borderRadius: 10, padding: '9px 11px', background: '#ffffff12', color: '#fff', display: 'flex', gap: 7, alignItems: 'center', fontSize: 11, fontWeight: 700 }}>
            {permission === 'granted' ? <BellRing size={14}/> : <Bell size={14}/>} {permissionLabel}
          </button>
          <button type="button" onClick={exportReport} style={{ border: '1px solid #a7f3d0', borderRadius: 10, padding: '9px 11px', background: '#ffffff12', color: '#fff', fontSize: 11, fontWeight: 700 }}>Export report</button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 13, fontSize: 10, color: '#d1fae5' }}>
        <span>{branches.length} active branches</span><span>·</span><span>{summary.current.length} orders in the last 30 days</span><span>·</span><span>Live updates while this workspace is open</span>
      </div>
    </section>

    {error && <p role="alert" style={{ margin: 0, padding: 11, borderRadius: 10, background: '#fef2f2', color: '#991b1b', fontSize: 12 }}>{error}</p>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
      {[
        { label: 'Completed order value', value: money(summary.revenue), note: 'Last 30 days', icon: TrendingUp },
        { label: 'Completed orders', value: String(summary.completed.length), note: 'Last 30 days', icon: Utensils },
        { label: 'Active orders', value: String(summary.active.length), note: 'Across all active branches', icon: Activity },
        { label: 'Orders needing attention', value: String(summary.delayed.length), note: 'Active for 15+ minutes', icon: Clock3 }
      ].map(metric => <article key={metric.label} style={cardStyle}><div style={{ display: 'flex', justifyContent: 'space-between', color: '#78716c', fontSize: 10 }}><span>{metric.label}</span><metric.icon size={16} color="#059669"/></div><b style={{ display: 'block', fontSize: 24, marginTop: 9, color: '#292524' }}>{metric.value}</b><small style={{ color: '#78716c', fontSize: 10 }}>{metric.note}</small></article>)}
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12 }}>
      <section style={cardStyle}>
        <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>Branch performance</h4>
        {summary.branchRows.map(branch => <div key={branch.id} style={{ padding: '10px 0', borderBottom: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11 }}><b>{branch.name}</b><b>{money(branch.revenue)}</b></div>
          <div style={{ height: 7, background: '#e7eee9', borderRadius: 99, overflow: 'hidden', margin: '7px 0' }}><div style={{ height: '100%', width: (summary.revenue > 0 ? Math.min(100, branch.revenue / summary.revenue * 100) : 0) + '%', background: 'linear-gradient(90deg,#10b981,#047857)', borderRadius: 99 }}/></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, color: '#78716c', fontSize: 10 }}><span>{branch.count} orders</span><span>{branch.active} active</span><span>{branch.delayed} delayed</span></div>
        </div>)}
        {!summary.branchRows.length && <p style={{ color: '#78716c', fontSize: 11 }}>No active branches found for this restaurant.</p>}
      </section>
      <section style={cardStyle}>
        <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>Most ordered dishes</h4>
        {summary.topItems.map(([name, count], index) => <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: 11 }}><span style={{ width: 21, height: 21, display: 'grid', placeItems: 'center', borderRadius: 7, background: '#ecfdf5', color: '#047857', fontWeight: 800 }}>{index + 1}</span><span style={{ flex: 1 }}>{name}</span><b>{count} sold</b></div>)}
        {!summary.topItems.length && <p style={{ color: '#78716c', fontSize: 11 }}>Completed order items will appear here.</p>}
        <p style={{ color: '#78716c', fontSize: 10, lineHeight: 1.5, marginBottom: 0 }}>Trend: {summary.growth === null ? 'A previous 30-day completed-sales baseline is not available yet.' : 'Completed-order value ' + (summary.growth >= 0 ? 'increased ' : 'decreased ') + Math.abs(summary.growth).toFixed(1) + '% versus the previous 30 days.'}</p>
      </section>
    </div>

    <section style={cardStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div><h4 style={{ margin: '0 0 4px', fontSize: 14 }}>Live order alerts</h4><p style={{ color: '#78716c', fontSize: 10, margin: 0 }}>New orders appear here when realtime updates are received.</p></div>
        <button type="button" onClick={() => window.location.reload()} disabled={loading} className="outline-btn" style={{ width: 'auto', padding: '8px 10px' }}><RefreshCw size={13}/> {loading ? 'Refreshing…' : 'Reload workspace'}</button>
      </div>
      <div style={{ display: 'grid', gap: 7, marginTop: 11 }}>
        {alerts.map(alert => <div key={alert.id} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, border: '1px solid #bbf7d0', borderRadius: 10, background: '#f0fdf4', padding: 10, fontSize: 11 }}><b>{alert.branch} · Order #{alert.number}</b><span style={{ color: '#78716c' }}>{new Date(alert.created_at).toLocaleTimeString()}</span></div>)}
        {!alerts.length && <p style={{ margin: 0, color: '#78716c', fontSize: 11 }}>Waiting for the next new order. Keep this owner workspace open for live alerts.</p>}
      </div>
    </section>
    <p style={{ margin: 0, color: '#78716c', fontSize: 10, lineHeight: 1.55 }}>Figures are based on the latest 3,000 orders from the last 60 days and completed-order totals, not independently verified payment settlement. Desktop alerts work while this owner workspace remains open and connected; background push delivery still needs a push subscription and secure sender configuration. This report uses INR because current order amounts are stored in paise; changing currency display alone would not convert payment values.</p>
  </div>
}
