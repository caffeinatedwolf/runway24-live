// Uploads a rendered Short to the @runway24live channel.
// usage: node video/upload.mjs video/out/AKL.mp4   (reads video/out/AKL.json for title and description)
// Needs YT_CLIENT_ID (public, set in the workflow), plus YT_CLIENT_SECRET and YT_REFRESH_TOKEN (GitHub Actions secrets).
// Until Google approves the project's audit, YouTube keeps API uploads private:
// make each one public from the YouTube app (and add music there if you like).
import { readFileSync, statSync } from "node:fs"

const file = process.argv[2]
const info = JSON.parse(readFileSync(file.replace(/\.mp4$/, ".json"), "utf8"))
// stray spaces or line breaks from copy and paste would make Google reject the values
const [YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN] = ["YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN"].map((k) => (process.env[k] || "").trim())
if (!YT_CLIENT_ID || !YT_CLIENT_SECRET || !YT_REFRESH_TOKEN) throw new Error("YouTube secrets not set")

const tok = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ client_id: YT_CLIENT_ID, client_secret: YT_CLIENT_SECRET, refresh_token: YT_REFRESH_TOKEN, grant_type: "refresh_token" }),
}).then((r) => r.json())
if (!tok.access_token) throw new Error("could not get a YouTube access token: " + (tok.error_description || tok.error))

const body = {
  snippet: {
    title: info.title,
    description: info.description,
    tags: ["plane spotting", "aviation", "airport", "timelapse", "flight tracking", info.airport, "runway24"],
    categoryId: "19", // Travel & Events
    defaultLanguage: "en",
  },
  status: { privacyStatus: "public", selfDeclaredMadeForKids: false, containsSyntheticMedia: false },
}
// Christmas: PUBLISH_AT schedules the video to go public later (YouTube needs it private until then).
// A time already past is ignored, so a late or manual run just publishes straight away.
const publishAt = (process.env.PUBLISH_AT || "").trim()
if (publishAt && Date.parse(publishAt) > Date.now() + 15 * 60 * 1000) {
  body.status.privacyStatus = "private"; body.status.publishAt = publishAt
  console.log(`scheduled to go public at ${publishAt}`)
}
const size = statSync(file).size
const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
  method: "POST",
  headers: { authorization: `Bearer ${tok.access_token}`, "content-type": "application/json", "x-upload-content-type": "video/mp4", "x-upload-content-length": String(size) },
  body: JSON.stringify(body),
})
if (!start.ok) throw new Error(`upload start failed: ${start.status} ${await start.text()}`)
const put = await fetch(start.headers.get("location"), { method: "PUT", headers: { "content-type": "video/mp4" }, body: readFileSync(file) })
const res = await put.json()
if (!put.ok) throw new Error(`upload failed: ${put.status} ${JSON.stringify(res)}`)
console.log(`uploaded https://youtube.com/shorts/${res.id} (${res.status?.privacyStatus})`)
