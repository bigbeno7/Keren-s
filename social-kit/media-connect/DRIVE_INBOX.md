# Media Connect — Google Drive inbox (fallback)

For when ChatGPT works in its normal account without the MCP connector. Folder in the KERENS Media Hub:

```
11 - Media Connect/
  MEDIA_CONNECT.md   this protocol
  Inbox/             ChatGPT (or Ben/Keren) adds job files and, if needed, the media files
  Results/           Claude writes one result file per job
```

## A job

One JSON file per import, named `JOB_<YYYYMMDD>_<KR-ID>_<NNN>.json`, e.g. `JOB_20261212_KR-CPYXZ22B_001.json`:

```json
{
  "item_id": "KR-CPYXZ22B",
  "kind": "video",
  "url": "https://v3b.fal.media/files/.../video.mp4",
  "model_id": "HM-XXXXXX",
  "generator": "fal-kling-2.1",
  "ai_generated": true,
  "note": "QC: compared with gallery photos 1-3; colour and skirt length match; hands OK."
}
```

When there is no public link, put the media file in `Inbox/` too and give its exact file name instead of
`url`: `"file": "KR-CPYXZ22B_video_001.mp4"`.

## Processing (Claude)

1. List `Inbox/`; a job is done when `Results/RESULT_<same name>.json` exists.
2. For each open job: `url` → `POST /api/connect/v1/imports` with `"via": "drive"` and
   `idempotency_key` = the job file name; `file` → download it from Drive and send the bytes to
   `POST /api/connect/v1/imports?item_id=…&kind=…&via=drive&idempotency_key=…`.
3. Write `Results/RESULT_<job name>.json` with the API answer (`job_id`, `status`, `preview_url`, `error`).
4. Never move, rename or delete files in `Inbox/` (the Drive connector cannot change files it did not
   make; results are new files instead). Nothing is published: Ben/Keren approve in the admin.

The idempotency key makes processing safe to repeat: a job sent twice returns the first result.
