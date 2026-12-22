#!/usr/bin/env python3
"""
HCCG Press Release Corpus Sync & Digest Generator
新竹市政府新聞語料同步與特徵萃取腳本

Usage:
  python sync_corpus.py digest
  python sync_corpus.py import path/to/exported.json [--category 市政資訊]
  python sync_corpus.py fetch [--categories 9 14 15 16 17] [--limit 15]
"""

from __future__ import annotations

import argparse
import html.parser
import json
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SKILL_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = SKILL_ROOT / "data"
REFS_DIR = SKILL_ROOT / "references"
DIGEST_PATH = REFS_DIR / "corpus-digest.md"
OVERRIDE_PATH = REFS_DIR / "leadership-and-slogans.md"
GEMINI_SKILL_DIR = SKILL_ROOT.parent.parent / "gemini-skills" / "draft-hccg-press-release"
GEMINI_REFS_DIR = GEMINI_SKILL_DIR / "references"

ARTICLE_TYPES: dict[str, str] = {
    "9": "做好準備",
    "14": "特色專題",
    "15": "施政亮點",
    "16": "市政資訊",
    "17": "活動快訊",
}
NAME_TO_TYPE_ID: dict[str, str] = {v: k for k, v in ARTICLE_TYPES.items()}

BASE_ORIGIN = "https://www.hccg.gov.tw"
LIST_QUERY_TEMPLATE = (
    "https://www.hccg.gov.tw/hccg/app/know/query"
    "?module=municipalnews&id=30122&selectArticleType={type_id}"
    "&page=0&pageSize={page_size}"
)

SPEAKER_RE = re.compile(
    r"((?:高虹安|林琨瀚|邱臣遠)?(?:市長|副市長|代理市長)(?:高虹安|林琨瀚|邱臣遠)?"
    r"(?:表示|指出|說明|強調|提醒|呼籲|補充|提到|說)|"
    r"(?:[一-龥]{2,5}(?:處|局|中心|動物園))(?:表示|指出|說明|強調|提醒|呼籲|補充|提到))"
)
QUOTE_RE = re.compile(r"「([^」]{2,16})」")
ROC_DATE_RE = re.compile(r"(\d{2,3})-(\d{1,2})-(\d{1,2})")


def roc_date_sort_key(date_str: str) -> tuple[int, int, int]:
    """Convert ROC date string (e.g. '115-11-26') into sortable tuple."""
    match = ROC_DATE_RE.search(date_str or "")
    if not match:
        return (0, 0, 0)
    return (int(match.group(1)), int(match.group(2)), int(match.group(3)))


def article_roc_date(article: dict[str, Any]) -> str:
    """Extract ROC publish date from an article record."""
    info = article.get("info") or {}
    if info.get("發布日期"):
        return str(info["發布日期"]).strip()
    meta = article.get("listMeta") or []
    for item in meta:
        if ROC_DATE_RE.search(str(item)):
            return str(item).strip()
    return ""


def detect_type_id(payload: dict[str, Any], fallback_name: str = "") -> str | None:
    """Infer selectArticleType ID from payload metadata, sourceUrl, or filename."""
    if payload.get("articleTypeId") and str(payload["articleTypeId"]) in ARTICLE_TYPES:
        return str(payload["articleTypeId"])
    if payload.get("articleTypeName") and str(payload["articleTypeName"]) in NAME_TO_TYPE_ID:
        return NAME_TO_TYPE_ID[str(payload["articleTypeName"])]
    source_url = str(payload.get("sourceUrl") or "")
    match = re.search(r"selectArticleType=(\d+)", source_url)
    if match and match.group(1) in ARTICLE_TYPES:
        return match.group(1)
    for name, tid in NAME_TO_TYPE_ID.items():
        if name in fallback_name:
            return tid
    return None


def load_override_text() -> str:
    """Read manual leadership/slogans override file if present."""
    if OVERRIDE_PATH.exists():
        return OVERRIDE_PATH.read_text(encoding="utf-8")
    return ""


def merge_articles(
    existing: list[dict[str, Any]], incoming: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], int]:
    """Merge incoming articles into existing list without duplicates, sorted newest-first."""
    by_key: dict[str, dict[str, Any]] = {}
    ordered_keys: list[str] = []

    def make_key(art: dict[str, Any]) -> str:
        url = str(art.get("url") or "").strip()
        if url:
            return f"url:{url}"
        return f"td:{art.get('title','')}|{article_roc_date(art)}"

    for art in existing:
        k = make_key(art)
        if k not in by_key:
            ordered_keys.append(k)
        by_key[k] = art

    added = 0
    for art in incoming:
        k = make_key(art)
        if k not in by_key:
            added += 1
            ordered_keys.append(k)
        by_key[k] = art

    merged = [by_key[k] for k in ordered_keys]
    merged.sort(key=lambda a: roc_date_sort_key(article_roc_date(a)), reverse=True)
    return merged, added


def load_category_payload(type_id: str) -> dict[str, Any]:
    """Load JSON payload for a category or initialize an empty structure."""
    name = ARTICLE_TYPES[type_id]
    path = DATA_DIR / f"{name}.json"
    if path.exists():
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    return {
        "type": "batch_articles",
        "articleTypeId": type_id,
        "articleTypeName": name,
        "sourceUrl": LIST_QUERY_TEMPLATE.format(type_id=type_id, page_size=15),
        "scrapedAt": datetime.now(timezone.utc).isoformat(),
        "totalFound": 0,
        "successCount": 0,
        "errorCount": 0,
        "articles": [],
        "errors": [],
    }


def save_category_payload(type_id: str, payload: dict[str, Any]) -> Path:
    """Save JSON payload for a category back to data/."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    name = ARTICLE_TYPES[type_id]
    path = DATA_DIR / f"{name}.json"
    articles = payload.get("articles") or []
    payload["articleTypeId"] = type_id
    payload["articleTypeName"] = name
    payload["successCount"] = len(articles)
    payload["totalFound"] = max(int(payload.get("totalFound") or 0), len(articles))
    with path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    return path


def cmd_import(paths: list[str], explicit_category: str | None) -> None:
    """Import external JSON file(s) exported by hccg-scraper-ext into data/."""
    for raw_path in paths:
        src = Path(raw_path)
        if not src.exists():
            print(f"[SKIP] 找不到檔案: {src}", file=sys.stderr)
            continue
        with src.open("r", encoding="utf-8") as f:
            incoming_payload = json.load(f)

        type_id = None
        if explicit_category:
            if explicit_category in ARTICLE_TYPES:
                type_id = explicit_category
            elif explicit_category in NAME_TO_TYPE_ID:
                type_id = NAME_TO_TYPE_ID[explicit_category]
        if not type_id:
            type_id = detect_type_id(incoming_payload, src.name)
        if not type_id:
            print(
                f"[ERROR] 無法辨識 {src.name} 的新聞分類，請加上 --category (如 市政資訊 或 16)",
                file=sys.stderr,
            )
            continue

        # Support single-article scrape as well as batch_articles
        incoming_articles: list[dict[str, Any]] = []
        if incoming_payload.get("type") == "article" and isinstance(
            incoming_payload.get("data"), dict
        ):
            art = dict(incoming_payload["data"])
            art["url"] = incoming_payload.get("sourceUrl", "")
            incoming_articles = [art]
        else:
            incoming_articles = incoming_payload.get("articles") or []

        target_payload = load_category_payload(type_id)
        merged, added = merge_articles(
            target_payload.get("articles") or [], incoming_articles
        )
        target_payload["articles"] = merged
        target_payload["scrapedAt"] = incoming_payload.get(
            "scrapedAt", datetime.now(timezone.utc).isoformat()
        )
        if incoming_payload.get("sourceUrl"):
            target_payload["sourceUrl"] = incoming_payload["sourceUrl"]

        out_path = save_category_payload(type_id, target_payload)
        print(
            f"[OK] {ARTICLE_TYPES[type_id]} ({out_path.name}): 新增 {added} 篇，累計 {len(merged)} 篇"
        )

    cmd_digest()


# --- Lightweight stdlib HTML parsers for optional `fetch` ---


class ListPageParser(html.parser.HTMLParser):
    """Extract article links from `.list_group .list ul li` on hccg.gov.tw."""

    def __init__(self) -> None:
        super().__init__()
        self.items: list[dict[str, Any]] = []
        self._in_list_group = False
        self._in_list = False
        self._in_li = False
        self._in_a = False
        self._in_subject = False
        self._in_info_p = False
        self._div_depth = 0
        self._list_depth = 0
        self._cur_href = ""
        self._cur_title_attr = ""
        self._cur_subject: list[str] = []
        self._cur_meta_buf: list[str] = []
        self._cur_meta: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        cls = (attr_map.get("class") or "").split()
        if tag == "div":
            if "list_group" in cls:
                self._in_list_group = True
                self._div_depth = 1
                return
            if self._in_list_group:
                self._div_depth += 1
                if "list" in cls:
                    self._in_list = True
                    self._list_depth = self._div_depth
        if self._in_list:
            if tag == "li":
                self._in_li = True
                self._cur_href = ""
                self._cur_title_attr = ""
                self._cur_subject = []
                self._cur_meta = []
            elif self._in_li and tag == "a" and attr_map.get("href"):
                self._in_a = True
                self._cur_href = (attr_map.get("href") or "").strip()
                self._cur_title_attr = (attr_map.get("title") or "").strip()
            elif self._in_a and tag == "p":
                if "subject" in cls:
                    self._in_subject = True
                else:
                    self._in_info_p = True
                    self._cur_meta_buf = []

    def handle_endtag(self, tag: str) -> None:
        if tag == "div" and self._in_list_group:
            if self._in_list and self._div_depth == self._list_depth:
                self._in_list = False
            self._div_depth -= 1
            if self._div_depth <= 0:
                self._in_list_group = False
        if self._in_a and tag == "p":
            if self._in_subject:
                self._in_subject = False
            elif self._in_info_p:
                self._in_info_p = False
                txt = re.sub(r"\s+", " ", "".join(self._cur_meta_buf)).strip()
                if txt:
                    self._cur_meta.append(txt)
        elif self._in_a and tag == "a":
            self._in_a = False
        elif self._in_li and tag == "li":
            self._in_li = False
            if self._cur_href:
                subj = re.sub(r"\s+", " ", "".join(self._cur_subject)).strip()
                title = subj or re.sub(r"\s+", " ", self._cur_title_attr).strip()
                self.items.append(
                    {
                        "title": title,
                        "url": urllib.parse.urljoin(BASE_ORIGIN, self._cur_href),
                        "meta": self._cur_meta,
                    }
                )

    def handle_data(self, data: str) -> None:
        if self._in_subject:
            self._cur_subject.append(data)
        elif self._in_info_p:
            self._cur_meta_buf.append(data)


class ArticleDetailParser(html.parser.HTMLParser):
    """Extract `.detail` fields from an hccg.gov.tw article page."""

    def __init__(self) -> None:
        super().__init__()
        self.found_detail = False
        self._in_detail = False
        self._detail_depth = 0
        self._capture_mode: str | None = None
        self._capture_depth = 0
        self._skip_quotea_depth = 0
        self._title_buf: list[str] = []
        self._summary_buf: list[str] = []
        self._editor_buf: list[str] = []
        self._info_p_buf: list[str] = []
        self.info: dict[str, str] = {}

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        cls = (attr_map.get("class") or "").split()
        if not self._in_detail and tag in ("div", "section") and "detail" in cls:
            self.found_detail = True
            self._in_detail = True
            self._detail_depth = 1
            return
        if not self._in_detail:
            return
        if tag in ("div", "section"):
            self._detail_depth += 1

        if self._skip_quotea_depth > 0:
            self._skip_quotea_depth += 1
            return
        if "quotea" in cls:
            self._skip_quotea_depth = 1
            return

        if self._capture_mode is None:
            if "d_title" in cls:
                self._capture_mode = "title"
                self._capture_depth = 1
            elif "d_sumary" in cls:
                self._capture_mode = "summary"
                self._capture_depth = 1
            elif "editor" in cls:
                self._capture_mode = "editor"
                self._capture_depth = 1
            elif "info" in cls:
                self._capture_mode = "info"
                self._capture_depth = 1
        else:
            if tag not in ("br", "img", "hr", "input"):
                self._capture_depth += 1
            if self._capture_mode == "info" and tag == "p":
                self._info_p_buf = []
            elif self._capture_mode in ("summary", "editor") and tag in ("br", "p"):
                buf = self._summary_buf if self._capture_mode == "summary" else self._editor_buf
                buf.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if not self._in_detail:
            return
        if self._skip_quotea_depth > 0:
            self._skip_quotea_depth -= 1
            if tag in ("div", "section"):
                self._detail_depth -= 1
            return
        if self._capture_mode is not None:
            if self._capture_mode == "info" and tag == "p":
                raw = re.sub(r"\s+", " ", "".join(self._info_p_buf)).strip()
                if "：" in raw:
                    k, v = raw.split("：", 1)
                    self.info[k.strip()] = v.strip()
            if tag not in ("br", "img", "hr", "input"):
                self._capture_depth -= 1
                if self._capture_depth <= 0:
                    self._capture_mode = None
        if tag in ("div", "section"):
            self._detail_depth -= 1
            if self._detail_depth <= 0:
                self._in_detail = False

    def handle_data(self, data: str) -> None:
        if self._skip_quotea_depth > 0:
            return
        if self._capture_mode == "title":
            self._title_buf.append(data)
        elif self._capture_mode == "summary":
            self._summary_buf.append(data)
        elif self._capture_mode == "editor":
            self._editor_buf.append(data)
        elif self._capture_mode == "info":
            self._info_p_buf.append(data)

    def to_article(self, list_item: dict[str, Any]) -> dict[str, Any] | None:
        if not self.found_detail:
            return None
        title = re.sub(r"\s+", " ", "".join(self._title_buf)).strip() or list_item["title"]
        summary_lines = [
            ln.strip() for ln in "".join(self._summary_buf).splitlines() if ln.strip()
        ]
        editor_lines = [
            ln.strip() for ln in "".join(self._editor_buf).splitlines() if ln.strip()
        ]
        return {
            "listTitle": list_item["title"],
            "listMeta": list_item.get("meta", []),
            "url": list_item["url"],
            "title": title,
            "summary": "\n".join(summary_lines),
            "content": "\n\n".join(editor_lines),
            "info": self.info,
            "images": [],
        }


def http_get_text(url: str, timeout: int = 30, retries: int = 2) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            )
        },
    )
    last_exc: Exception | None = None
    for attempt in range(retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read().decode("utf-8", errors="replace")
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_exc = exc
            if attempt < retries:
                time.sleep(2.0 * (attempt + 1))
                continue
            raise
    assert last_exc is not None
    raise last_exc


def cmd_fetch(categories: list[str], limit: int, delay: float) -> None:
    """Incrementally fetch latest articles from hccg.gov.tw for selected categories."""
    for cat in categories:
        type_id = cat if cat in ARTICLE_TYPES else NAME_TO_TYPE_ID.get(cat)
        if not type_id:
            print(f"[SKIP] 未知分類: {cat}", file=sys.stderr)
            continue

        list_url = LIST_QUERY_TEMPLATE.format(type_id=type_id, page_size=limit)
        print(f"[FETCH] {ARTICLE_TYPES[type_id]} ({type_id}) -> {list_url}")
        try:
            list_html = http_get_text(list_url)
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            print(f"[ERROR] 無法連線取得列表 ({ARTICLE_TYPES[type_id]}): {exc}", file=sys.stderr)
            continue

        list_parser = ListPageParser()
        list_parser.feed(list_html)
        candidates = list_parser.items[:limit]

        payload = load_category_payload(type_id)
        existing_urls = {
            str(a.get("url") or "").strip() for a in (payload.get("articles") or [])
        }
        new_items = [it for it in candidates if it["url"] not in existing_urls]
        print(f"  列表偵測 {len(candidates)} 筆，其中新文章 {len(new_items)} 筆")

        fetched_articles: list[dict[str, Any]] = []
        for idx, item in enumerate(new_items):
            try:
                art_html = http_get_text(item["url"])
                detail_parser = ArticleDetailParser()
                detail_parser.feed(art_html)
                parsed = detail_parser.to_article(item)
                if parsed:
                    fetched_articles.append(parsed)
                    print(f"  + ({idx+1}/{len(new_items)}) {parsed['title'][:36]}")
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                print(f"  ! 擷取失敗 {item['url']}: {exc}", file=sys.stderr)
            if idx < len(new_items) - 1:
                time.sleep(delay)

        if fetched_articles:
            merged, added = merge_articles(
                payload.get("articles") or [], fetched_articles
            )
            payload["articles"] = merged
            payload["scrapedAt"] = datetime.now(timezone.utc).isoformat()
            save_category_payload(type_id, payload)
            print(f"  [SAVED] 新增 {added} 篇，目前共 {len(merged)} 篇")

    cmd_digest()


def cmd_digest() -> None:
    """Analyze all JSON files in data/ and write lightweight references/corpus-digest.md."""
    REFS_DIR.mkdir(parents=True, exist_ok=True)
    override_text = load_override_text()

    all_recent_quotes: Counter[str] = Counter()
    all_legacy_quotes: Counter[str] = Counter()
    recent_speakers: Counter[str] = Counter()
    legacy_speakers: Counter[str] = Counter()
    cat_summaries: list[str] = []
    sample_blocks: list[str] = []

    # Determine latest ROC year across corpus for temporal split
    all_years: list[int] = []
    loaded: list[tuple[str, str, dict[str, Any]]] = []
    for type_id, name in ARTICLE_TYPES.items():
        path = DATA_DIR / f"{name}.json"
        if not path.exists():
            continue
        with path.open("r", encoding="utf-8") as f:
            payload = json.load(f)
        loaded.append((type_id, name, payload))
        for art in payload.get("articles") or []:
            y = roc_date_sort_key(article_roc_date(art))[0]
            if y > 0:
                all_years.append(y)

    latest_year = max(all_years) if all_years else 115

    for type_id, name, payload in loaded:
        articles = list(payload.get("articles") or [])
        articles.sort(key=lambda a: roc_date_sort_key(article_roc_date(a)), reverse=True)
        dates = [article_roc_date(a) for a in articles if article_roc_date(a)]
        min_date = min(dates, key=roc_date_sort_key) if dates else "-"
        max_date = max(dates, key=roc_date_sort_key) if dates else "-"
        scraped_at = str(payload.get("scrapedAt") or "-")[:10]

        depts: Counter[str] = Counter()
        para_counts: list[int] = []
        mayor_p2 = 0
        cat_quotes: Counter[str] = Counter()

        for art in articles:
            info = art.get("info") or {}
            if info.get("發布單位"):
                depts[info["發布單位"]] += 1
            content = str(art.get("content") or "")
            paras = [p.strip() for p in content.split("\n\n") if p.strip()]
            para_counts.append(len(paras))
            if len(paras) > 1 and ("市長" in paras[1]):
                mayor_p2 += 1

            roc_y = roc_date_sort_key(article_roc_date(art))[0]
            is_recent = roc_y >= latest_year
            for sp in SPEAKER_RE.findall(content):
                if is_recent:
                    recent_speakers[sp] += 1
                else:
                    legacy_speakers[sp] += 1
            for q in QUOTE_RE.findall(content):
                cat_quotes[q] += 1
                if is_recent:
                    all_recent_quotes[q] += 1
                else:
                    all_legacy_quotes[q] += 1

        avg_p = round(sum(para_counts) / len(para_counts), 1) if para_counts else 0
        top_depts = "、".join(f"{k}({v})" for k, v in depts.most_common(4))
        cat_summaries.append(
            f"| {name} (`{type_id}`) | {len(articles)} | `{min_date}` ～ `{max_date}` | "
            f"`{scraped_at}` | {avg_p} 段 | {mayor_p2}/{len(articles)} | {top_depts} |"
        )

        # Pick newest representative article excerpt
        if articles:
            rep = articles[0]
            rep_paras = [p.strip() for p in str(rep.get("content") or "").split("\n\n") if p.strip()]
            lead = rep_paras[0][:140] + ("…" if len(rep_paras[0]) > 140 else "") if rep_paras else ""
            p2 = rep_paras[1][:140] + ("…" if len(rep_paras[1]) > 140 else "") if len(rep_paras) > 1 else ""
            top_q = "、".join(f"「{k}」({v})" for k, v in cat_quotes.most_common(5))
            sample_blocks.append(
                f"### {name}（`selectArticleType={type_id}`）\n"
                f"- **最新範例標題**：`{rep.get('title','')}`（{article_roc_date(rep)}／{(rep.get('info') or {}).get('發布單位','')}）\n"
                f"- **導言寫法 (Lead)**：{lead}\n"
                f"- **第二段接續**：{p2}\n"
                f"- **高頻引號詞彙**：{top_q or '（無）'}\n"
            )

    # Detect candidate slogans in recent corpus not yet documented in leadership-and-slogans.md
    candidate_slogans: list[str] = []
    for phrase, cnt in all_recent_quotes.most_common(40):
        if cnt >= 2 and phrase not in override_text:
            candidate_slogans.append(f"`「{phrase}」` ({cnt}次)")

    recent_sp_str = "、".join(f"{k}({v})" for k, v in recent_speakers.most_common(12))
    legacy_sp_str = "、".join(f"{k}({v})" for k, v in legacy_speakers.most_common(8))
    recent_q_str = "、".join(f"「{k}」({v})" for k, v in all_recent_quotes.most_common(15))

    now_local = datetime.now().strftime("%Y-%m-%d %H:%M")
    md_lines = [
        "# 新竹市政府新聞語料自動萃取摘要 (HCCG Corpus Digest)",
        "",
        f"> **自動生成檔案**：由 `scripts/sync_corpus.py` 彙整 `data/*.json` 產生（更新時間：`{now_local}`）。",
        "> **優先權提醒**：若本摘要中的歷史稱謂或口號與 `references/leadership-and-slogans.md` 衝突，**一律以 `leadership-and-slogans.md`（人工覆寫層）為準**。",
        "",
        "---",
        "",
        "## 1. 五類新聞語料統計總覽 (Corpus Overview)",
        "",
        "| 新聞分類 (Type ID) | 篇數 | 發布日期區間 | 最後同步 | 平均段落 | 第2段市長引述比 | 主要發布單位 (Top 4) |",
        "| :--- | :---: | :--- | :--- | :---: | :---: | :--- |",
        *cat_summaries,
        "",
        "---",
        "",
        f"## 2. 時間加權語言特徵（基準最新年度：{latest_year} 年）",
        "",
        f"- **近期語料常見發言句型 ({latest_year} 年起)**：{recent_sp_str or '（尚無資料）'}",
        f"- **歷史語料發言句型 ({latest_year} 年前，僅供結構參考，禁止直接沿用舊首長職稱)**：{legacy_sp_str or '（無）'}",
        f"- **近期高頻引號關鍵詞／口號**：{recent_q_str or '（無）'}",
        "",
        "### 新發現候選用語提醒（尚未收錄於 `leadership-and-slogans.md`）",
        "- " + ("、".join(candidate_slogans[:15]) if candidate_slogans else "目前無未收錄之高頻新詞。"),
        "",
        "---",
        "",
        "## 3. 各分類最新範例節錄 (Latest Category Excerpts)",
        "",
        *sample_blocks,
    ]

    DIGEST_PATH.write_text("\n".join(md_lines), encoding="utf-8")
    print(f"[DIGEST] 已更新 {DIGEST_PATH}")
    sync_gemini_web_references()


def sync_gemini_web_references() -> None:
    """Sync pure Markdown reference files to gemini-skills/ for Google Gemini Web upload."""
    if not GEMINI_SKILL_DIR.exists():
        return
    GEMINI_REFS_DIR.mkdir(parents=True, exist_ok=True)
    synced: list[str] = []
    for md_file in sorted(REFS_DIR.glob("*.md")):
        if md_file.name.startswith("."):
            continue
        shutil.copy2(md_file, GEMINI_REFS_DIR / md_file.name)
        synced.append(md_file.name)
    if synced:
        print(f"[GEMINI-SYNC] 已同步 {len(synced)} 份參考檔至 {GEMINI_REFS_DIR}: {', '.join(synced)}")


def main() -> None:
    parser = argparse.ArgumentParser(description="HCCG Press Release Corpus Sync Tool")
    subparsers = parser.add_subparsers(dest="command", required=False)

    subparsers.add_parser("digest", help="重新分析 data/*.json 並產出 references/corpus-digest.md")

    p_import = subparsers.add_parser("import", help="匯入 hccg-scraper-ext 匯出的 JSON 並更新摘要")
    p_import.add_argument("files", nargs="+", help="欲匯入的 JSON 檔案路徑")
    p_import.add_argument("--category", default=None, help="手動指定分類名稱或 ID (9/14/15/16/17)")

    p_fetch = subparsers.add_parser("fetch", help="直接從 hccg.gov.tw 增量抓取最新新聞並更新摘要")
    p_fetch.add_argument(
        "--categories",
        nargs="+",
        default=list(ARTICLE_TYPES.keys()),
        help="欲抓取的分類 ID 或名稱 (預設全部 5 類)",
    )
    p_fetch.add_argument("--limit", type=int, default=15, help="每類最多檢查最新 N 筆 (預設 15)")
    p_fetch.add_argument("--delay", type=float, default=0.8, help="請求間隔秒數 (預設 0.8)")

    args = parser.parse_args()
    cmd = args.command or "digest"
    if cmd == "digest":
        cmd_digest()
    elif cmd == "import":
        cmd_import(args.files, args.category)
    elif cmd == "fetch":
        cmd_fetch(args.categories, args.limit, args.delay)


if __name__ == "__main__":
    main()
