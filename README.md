# AAIT 電腦維修內部 CRM（Offline-First PWA）

專為電腦維修店內部職員打造的 **線上／離線雙用 CRM 與維修紀錄系統**，採用 **GitHub Pages（前端 PWA） + Supabase（PostgreSQL / Auth / RLS） + 本機 IndexedDB（Dexie.js）** 架構。

## 核心特色

- **離線優先（Offline-First）**：透過 Service Worker 快取 App 並以 IndexedDB 儲存完整本機資料；斷網時依然能搜尋客戶、建立維修工單、記錄客戶聯繫與跟進提醒，恢復連線後自動或手動同步至 Supabase。
- **CRM 客戶關係中心**：以 `客戶 -> 名下裝置 -> 維修工單 -> 溝通跟進紀錄` 串聯，來店／來電輸入電話末碼秒查歷史機況、偏好與消費統計。
- **每日待跟進儀表板**：自動彙整「報價超過 48 小時未回覆」、「待取件超過 7 天未領」、「到期應聯繫跟進」清單。
- **內部資訊與客戶收據分離**：零件成本、毛利、開機密碼提示、內部交接備註僅限職員介面可見；列印收據時自動隱藏內部敏感欄位。
- **一鍵話術生成**：自動帶入客戶稱呼、型號、報價與保固天數，一鍵複製或開啟 WhatsApp 對話。
- **嚴格內部權限（RLS）**：需在 Supabase `staff_profiles` 啟用帳號才可存取雲端資料，支援一鍵停用離職職員。

---

## 快速設定步驟

### 1. 設定 Supabase 後端

1. 前往 [Supabase](https://supabase.com/) 建立免費專案。
2. 進入 **Authentication -> Providers -> Email**：建議關閉 **Allow new users to sign up**（僅由管理員手動建立職員帳號）。
3. 進入 **SQL Editor**，貼上並執行 [`supabase/schema.sql`](supabase/schema.sql)。
4. 在 **Authentication -> Users** 新增第一位店長/管理員帳號（記下該使用者的 `User UID`）。
5. 回到 **SQL Editor** 執行以下 SQL 將該帳號加入啟用職員白名單：
   ```sql
   insert into public.staff_profiles (id, full_name, role, is_active)
   values ('貼上剛才的-USER-UID', '店長姓名', 'admin', true);
   ```
6. 到 **Project Settings -> API** 複製 `Project URL` 與 `anon public` key。

### 2. 本機開發與測試

```bash
npm install
cp .env.example .env
# 編輯 .env 填入 VITE_SUPABASE_URL 與 VITE_SUPABASE_ANON_KEY
npm run dev
```

> 若尚未設定 `.env` 中的 Supabase 金鑰，系統會提供 **「本機離線試用模式」**，讓你先體驗完整的離線 IndexedDB 建檔、開單、CRM 跟進與列印功能；之後隨時可在登入頁或 GitHub Secrets 補上 Supabase 設定。

### 3. 部署到 GitHub Pages（GitHub Actions 自動部署）

1. 將此專案推送至 GitHub 專案 `aait-repair-crm` 的 `main` 分支。
2. 到 GitHub Repo 的 **Settings -> Pages -> Build and deployment -> Source** 選擇 **GitHub Actions**。
3. 到 **Settings -> Secrets and variables -> Actions** 新增兩個 **Variables**（或 Secrets）：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - （選填）`VITE_SHOP_NAME`、`VITE_SHOP_PHONE`
4. 每次 push 到 `main` 分支，[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 會自動建置並發佈到：
   `https://aaitsystemltd-netizen.github.io/aait-repair-crm/`
