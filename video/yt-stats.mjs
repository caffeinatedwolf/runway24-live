// Daily YouTube numbers for the private dashboard (runway24.live/admin).
// Runs in GitHub Actions (.github/workflows/youtube-stats.yml). Reads the channel's statistics and the
// last 28 days of YouTube Analytics (views, watch time, countries, ages, traffic sources, top Shorts),
// then hands them to the site, which proves the call came from this workflow with GitHub's OIDC token.
// Needs YT_CLIENT_ID, YT_CLIENT_SECRET and YT_STATS_REFRESH_TOKEN (read-only access: youtube.readonly
// and yt-analytics.readonly). The upload token is separate and untouched.
const BASE = process.env.R24_BASE || "https://runway24.live"
const [ID, SECRET, REFRESH] = ["YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_STATS_REFRESH_TOKEN"].map((k) => (process.env[k] || "").trim())
if (!ID || !SECRET || !REFRESH) throw new Error("YouTube stats secrets not set")

const tok = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ client_id: ID, client_secret: SECRET, refresh_token: REFRESH, grant_type: "refresh_token" }),
}).then((r) => r.json())
if (!tok.access_token) throw new Error("no access token: " + (tok.error_description || tok.error))
const get = async (url) => {
  const r = await fetch(url, { headers: { authorization: `Bearer ${tok.access_token}` } })
  const j = await r.json()
  if (!r.ok) throw new Error(`${url.split("?")[0]} ${r.status} ${JSON.stringify(j.error?.message || j).slice(0, 200)}`)
  return j
}
const day = (d) => d.toISOString().slice(0, 10)
const end = new Date(), start = new Date(Date.now() - 28 * 86400000)
const report = (q) => get(`https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=${day(start)}&endDate=${day(end)}&${q}`)
  .then((j) => j.rows || []).catch((e) => { console.error(e.message); return [] })

const ch = (await get("https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&mine=true")).items?.[0]
const [totals, daily, countries, ages, sources, top] = await Promise.all([
  report("metrics=views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,shares"),
  report("metrics=views,subscribersGained&dimensions=day&sort=day"),
  report("metrics=views&dimensions=country&sort=-views&maxResults=12"),
  report("metrics=viewerPercentage&dimensions=ageGroup&sort=ageGroup"),
  report("metrics=views&dimensions=insightTrafficSourceType&sort=-views&maxResults=8"),
  report("metrics=views,estimatedMinutesWatched&dimensions=video&sort=-views&maxResults=8"),
])
let titles = {}
if (top.length) {
  const v = await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${top.map((r) => r[0]).join(",")}`)
  titles = Object.fromEntries((v.items || []).map((i) => [i.id, i.snippet.title]))
}
const t = totals[0] || []
const data = {
  at: new Date().toISOString(), period: { start: day(start), end: day(end) },
  channel: { title: ch?.snippet?.title, subscribers: Number(ch?.statistics?.subscriberCount || 0), views: Number(ch?.statistics?.viewCount || 0), videos: Number(ch?.statistics?.videoCount || 0) },
  last28: { views: t[0] || 0, minutes: t[1] || 0, avgViewSecs: t[2] || 0, subsGained: t[3] || 0, subsLost: t[4] || 0, likes: t[5] || 0, shares: t[6] || 0 },
  daily: daily.map((r) => ({ day: r[0], views: r[1], subs: r[2] })),
  countries: countries.map((r) => [r[0], r[1]]),
  ages: ages.map((r) => [r[0].replace("age", "").replace("-", "–"), r[1]]),
  sources: sources.map((r) => [r[0], r[1]]),
  top: top.map((r) => ({ id: r[0], title: titles[r[0]] || r[0], views: r[1], minutes: r[2] })),
}

const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, rt = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN
const oidc = (await fetch(`${url}&audience=runway24.live`, { headers: { authorization: `bearer ${rt}` } }).then((r) => r.json())).value
const r = await fetch(`${BASE}/api/youtube-stats`, { method: "POST", headers: { authorization: `Bearer ${oidc}`, "content-type": "application/json" }, body: JSON.stringify(data) })
if (!r.ok) throw new Error(`site ${r.status} ${await r.text()}`)
console.log(`saved: ${data.channel.subscribers} subscribers, ${data.last28.views} views in 28 days`)
