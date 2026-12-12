export const missing = 'Insufficient data'
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const fullTime = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
  second: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
})

export function money(value: number | null) {
  if (value === null) return missing
  if (value > 0 && value < 0.01) return '<$0.01'
  return usd.format(value)
}

// Keep labels readable on narrow screens. View data retains full precision.
export function compactMoney(value: number | null) {
  if (value === null || value < 100_000) return money(value)
  if (value < 10_000_000) return money(Math.round(value))
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
  }).format(value)
}

export function pct(value: number | null) {
  if (value === null) return missing
  if (value > 0 && value < 0.1) return '<0.1%'
  if (value > 99.9 && value < 100) return '>99.9%'
  return Number(value.toFixed(1)) + '%'
}

export function time(value: string | null) {
  return value ? fullTime.format(new Date(value)) + ' UTC' : missing
}

export function duration(from: string | null, to: string | null) {
  if (!from || !to) return missing
  const seconds = (Date.parse(to) - Date.parse(from)) / 1000
  if (seconds < 60) return Math.floor(seconds) + 's'
  const hours = Math.floor(seconds / 3600)
  return (hours ? hours + 'h ' : '') + Math.floor(seconds / 60) % 60 + 'm'
}

export function shortAddress(address: string) {
  return address.slice(0, 6) + '…' + address.slice(-5)
}
