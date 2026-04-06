# STF T1 AssetTrack 升級與優化計畫

根據您的需求，本次升級包含品牌重塑、表單與彈窗體驗優化、進階管理員借用資料編輯（具防呆機制）、CSV 檔名智慧化，最後將透過自動化工具啟動測試伺服器截圖驗證。

## Proposed Changes

### 1. 系統更名與視覺修正 (Branding & UI Fix)
*   修改 `index.html`: `Nexus Inventory` 替換為 `STF T1 AssetTrack`。
*   修改 `styles.css`: 加強 `.modal-overlay` 遮罩厚度、加強表單 `:invalid` 與 `:focus` 效果、加入 `.note-saved-success` 動畫。

### 2. 全域熱鍵與視覺反饋 (UX Improvement)
*   在 `app.js` 加入 `keydown` 監聽 Escape 鍵關閉視窗。
*   操作「備註」時加入綠色高亮動畫。

### 3. 管理員權限與防呆 (Advanced Admin Controls)
*   於 `app.js` 實作借用明細編輯邏輯 `editRentDetail()`。包含 `window.confirm` 與庫存防呆警告。

### 4. 動態 CSV 模板 (Smart Export)
*   實作動態檔名 `設備清單模板_YYYYMMDD.csv`。

### 5. Automation Testing
*   執行自動化測試腳本訪問本地伺服器並截圖。
