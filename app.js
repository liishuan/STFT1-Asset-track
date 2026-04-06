// ======= Data Models ======
// structure: { id, name, total, available, rentDetails: [{ userName, qty, date, reason, remark }] }
const DEFAULT_INVENTORY = [
    { id: 'eq1', name: 'MacBook Pro M3 Max', total: 5, available: 3, rentDetails: [{ userName: '張三', qty: 1, date: '2026-04-07', reason: '出差展架', remark: '損壞處理中'}, { userName: '李四', qty: 1, date: '2026-04-05', reason: '專案開發', remark: ''}] },
    { id: 'eq2', name: 'Sony A7IV 相機', total: 2, available: 2, rentDetails: [] },
    { id: 'eq3', name: 'iPad Pro 12.9"', total: 8, available: 1, rentDetails: [{ userName: '部門測試', qty: 7, date: '2026-04-01', reason: 'QA 測試', remark: ''}] },
];

const DB_KEY = 'STF_T1_AssetTrack_Data';
let appData = JSON.parse(localStorage.getItem(DB_KEY));
let inventory = (appData && appData.inventory) ? appData.inventory : DEFAULT_INVENTORY;
let orders = (appData && appData.orders) ? appData.orders : [];
let currentRole = 'user'; // 'user' or 'admin'
let currentMainView = 'equipment'; // 'equipment' or 'applicant'

// ======= DOM Elements ======
const roleSelect = document.getElementById('role-select');
const eqGrid = document.getElementById('equipment-grid');
const applicantList = document.getElementById('applicant-list');

const adminDashboardActions = document.getElementById('admin-dashboard-actions');
const pendingBadge = document.getElementById('pending-badge');
const viewBtnEq = document.getElementById('view-btn-eq');
const viewBtnUser = document.getElementById('view-btn-user');
const eqView = document.getElementById('equipment-view');
const userView = document.getElementById('applicant-view');
const searchEq = document.getElementById('search-eq');
const searchUser = document.getElementById('search-user');

// Modals
const reqModal = document.getElementById('request-modal');
const adminModal = document.getElementById('admin-modal');
const reqForm = document.getElementById('request-form');
const addEqForm = document.getElementById('add-eq-form');
const adminInvList = document.getElementById('admin-inv-list');
const csvUploadZone = document.getElementById('csv-upload-zone');
const csvFileInput = document.getElementById('csv-file-input');

// ======= Initialization ======
function init() {
    setupEventListeners();
    updateUI();
}

function saveData() {
    // Basic data integrity check
    inventory.forEach(eq => {
        if(eq.available < 0) eq.available = 0;
        if(eq.available > eq.total) eq.available = eq.total;
    });
    localStorage.setItem(DB_KEY, JSON.stringify({ inventory, orders }));
}

// ======= Update UI Hub =======
function updateUI() {
    const pendingOrders = orders.filter(o => o.status === 'pending').length;
    
    // Admin Dashboard Elements
    if (currentRole === 'admin') {
        adminDashboardActions.classList.remove('hidden');
        if (pendingOrders > 0) {
            pendingBadge.textContent = pendingOrders;
            pendingBadge.classList.remove('hidden');
        } else {
            pendingBadge.classList.add('hidden');
        }
    } else {
        adminDashboardActions.classList.add('hidden');
    }

    // Main Views
    if (currentMainView === 'equipment') {
        renderEquipments(searchEq.value);
    } else {
        renderApplicantOverview(searchUser.value);
    }
}

function switchMainView(viewType) {
    currentMainView = viewType;
    if (viewType === 'equipment') {
        viewBtnEq.classList.add('active');
        viewBtnUser.classList.remove('active');
        eqView.classList.remove('hidden');
        userView.classList.add('hidden');
        searchEq.classList.remove('hidden');
        searchUser.classList.add('hidden');
    } else {
        viewBtnEq.classList.remove('active');
        viewBtnUser.classList.add('active');
        eqView.classList.add('hidden');
        userView.classList.remove('hidden');
        searchEq.classList.add('hidden');
        searchUser.classList.remove('hidden');
    }
    updateUI();
}

// ======= Render Equipment Cards =======
function renderEquipments(filterText = '') {
    const filtered = inventory.filter(eq => eq.name.toLowerCase().includes(filterText.toLowerCase()));
    
    eqGrid.innerHTML = filtered.map(eq => {
        const usagePercent = eq.total === 0 ? 0 : Math.round(((eq.total - eq.available) / eq.total) * 100);
        let statusClass = 'status-in-stock', statusText = '在庫充足';
        if (eq.available === 0) { statusClass = 'status-out-stock'; statusText = '已全數出借'; }
        else if (eq.available <= eq.total * 0.3) { statusClass = 'status-low-stock'; statusText = '庫存緊張'; }

        const rentListHTML = eq.rentDetails.length > 0 
            ? `<div class="rent-list">
                 ${eq.rentDetails.map(r => `
                    <div class="rent-item">
                        <div class="rent-item-top">
                            <span>👱‍♂️ ${r.userName} ${r.remark ? `<strong style="color:var(--warning)">(${r.remark})</strong>` : ''}</span>
                            <span>x ${r.qty}</span>
                        </div>
                        ${r.date || r.reason ? `<div class="rent-item-meta">${r.date || ''} | ${r.reason || ''}</div>` : ''}
                    </div>
                 `).join('')}
               </div>`
            : `<div class="rent-list" style="color:var(--text-secondary); padding:0.5rem">無借用紀錄</div>`;

        return `
            <div class="eq-card">
                <div class="eq-header">
                    <span class="eq-title">${eq.name}</span>
                    <span class="status-badge ${statusClass}">${statusText}</span>
                </div>
                <div class="eq-details">
                    <div style="display:flex; justify-content:space-between; margin-bottom:0.25rem;">
                        <span class="qty-text">總計 ${eq.total} / 可用 ${eq.available}</span>
                        <span>${usagePercent}% 借出</span>
                    </div>
                    <div class="progress-bar-bg">
                        <div class="progress-fill" style="width: ${usagePercent}%"></div>
                    </div>
                    <strong>租借明細：</strong>
                    ${rentListHTML}
                </div>
                ${currentRole === 'user' ? 
                 `<button class="btn btn-primary btn-req" onclick="openRequestModal('${eq.id}')" ${eq.available === 0 ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''}>
                    申請租借
                  </button>` : ''}
            </div>
        `;
    }).join('');
}

// ======= Render Applicant Overview =======
function renderApplicantOverview(filterText = '') {
    // 1. Group records by user
    const usersData = {};
    inventory.forEach(eq => {
        eq.rentDetails.forEach(rent => {
            if (!usersData[rent.userName]) usersData[rent.userName] = [];
            usersData[rent.userName].push({ eqName: eq.name, ...rent });
        });
    });

    // 2. Filter & Render
    const targetQuery = filterText.toLowerCase();
    const userNames = Object.keys(usersData).filter(name => name.toLowerCase().includes(targetQuery));

    if (userNames.length === 0) {
        applicantList.innerHTML = `<div class="glass-panel-light text-center" style="color:var(--text-secondary)">找不到符合條件的申請人，或系統目前無外借設備。</div>`;
        return;
    }

    applicantList.innerHTML = userNames.map(name => {
        const items = usersData[name];
        const itemChips = items.map(item => `
            <div class="app-item-chip">
                <div style="display:flex; justify-content:space-between; font-weight:600;">
                    <span>${item.eqName}</span>
                    <span style="color:var(--accent-blue)">x${item.qty}</span>
                </div>
                <div style="font-size:0.8rem; color:var(--text-secondary)">日期：${item.date || '未填'}</div>
                <div style="font-size:0.8rem; color:var(--text-secondary)">事由：${item.reason || '未填'}</div>
                ${item.remark ? `<div style="font-size:0.8rem; color:var(--warning)">管理員註記：${item.remark}</div>` : ''}
            </div>
        `).join('');

        return `
            <div class="applicant-card">
                <div class="app-card-header">👱‍♂️ ${name}</div>
                <div class="app-items">${itemChips}</div>
            </div>
        `;
    }).join('');
}

// ======= Request Modal Logic =======
function openRequestModal(eqId) {
    const eq = inventory.find(i => i.id === eqId);
    if (!eq || eq.available === 0) return;

    document.getElementById('modal-eq-name').textContent = eq.name;
    document.getElementById('req-eq-id').value = eq.id;
    document.getElementById('req-qty').max = eq.available;
    document.getElementById('req-qty').value = 1;
    document.getElementById('req-max-qty').textContent = `最大可借數量：${eq.available}`;
    // default date today
    document.getElementById('req-date').value = new Date().toISOString().split('T')[0];
    
    reqModal.classList.remove('hidden');
}

function processRequest(e) {
    e.preventDefault();
    const eqId = document.getElementById('req-eq-id').value;
    const userName = document.getElementById('req-name').value;
    const qty = parseInt(document.getElementById('req-qty').value, 10);
    const date = document.getElementById('req-date').value;
    const reason = document.getElementById('req-reason').value;

    const eq = inventory.find(i => i.id === eqId);
    if (!eq || qty > eq.available) return alert("申請數量超過可用庫存！");

    orders.push({
        id: 'ord_' + Date.now(),
        eqId, eqName: eq.name,
        userName, qty, date, reason,
        status: 'pending',
        timestamp: new Date().toLocaleString()
    });

    saveData();
    updateUI();
    closeModal('request-modal');
    reqForm.reset();
}

// ======= Admin Approval Center Logic =======
function openAdminPanel(tab) {
    adminModal.classList.remove('hidden');
    switchAdminTab(tab);
}

function switchAdminTab(tabName) {
    const btnOrders = document.getElementById('tab-btn-orders');
    const btnInv = document.getElementById('tab-btn-inventory');
    const panelOrders = document.getElementById('tab-orders');
    const panelInv = document.getElementById('tab-inventory');

    if (tabName === 'orders') {
        btnOrders.classList.add('active'); btnInv.classList.remove('active');
        panelOrders.classList.remove('hidden'); panelInv.classList.add('hidden');
        renderAdminOrders();
    } else {
        btnOrders.classList.remove('active'); btnInv.classList.add('active');
        panelOrders.classList.add('hidden'); panelInv.classList.remove('hidden');
        renderAdminInventory();
    }
}

function renderAdminOrders() {
    const listContainer = document.getElementById('admin-orders-list');
    const pendingOrders = orders.filter(o => o.status === 'pending');

    if (pendingOrders.length === 0) {
        listContainer.innerHTML = '<p style="color:var(--text-secondary); text-align:center;">目前沒有待審核的工單。</p>';
        return;
    }

    listContainer.innerHTML = pendingOrders.map(o => `
        <div class="eq-card" style="margin-bottom:1rem; flex-direction:row; align-items:center;">
            <div style="flex-grow:1">
                <div style="font-weight:600; margin-bottom:0.25rem; font-size:1.1rem">${o.eqName} <span style="color:var(--accent-blue)">(數量: ${o.qty})</span></div>
                <div style="font-size:0.875rem; color:var(--text-secondary)">
                    申請人: ${o.userName} | 日期: ${o.date}<br>
                    原因: ${o.reason || '無'} | 申請時間: ${o.timestamp}
                </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:0.5rem;">
                <button type="button" class="btn btn-sm btn-approve" onclick="approveOrder('${o.id}')">核准</button>
                <button type="button" class="btn btn-sm btn-reject" onclick="rejectOrder('${o.id}')">退回</button>
            </div>
        </div>
    `).join('');
}

function approveOrder(orderId) {
    const orderIndex = orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) return;
    const order = orders[orderIndex];
    const eq = inventory.find(i => i.id === order.eqId);
    
    if (!eq || eq.available < order.qty) return alert("操作失敗：目前庫存不足以核准此單！");

    orders[orderIndex].status = 'approved';
    eq.available -= order.qty;
    
    const existingRent = eq.rentDetails.find(r => r.userName === order.userName);
    if (existingRent) {
        existingRent.qty += order.qty;
        existingRent.date = order.date;
        existingRent.reason = existingRent.reason ? existingRent.reason + ';' + order.reason : order.reason;
    } else {
        eq.rentDetails.push({ userName: order.userName, qty: order.qty, date: order.date, reason: order.reason, remark: '' });
    }

    saveData();
    updateUI();
    renderAdminOrders();
}

function rejectOrder(orderId) {
    const orderIndex = orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) return;
    orders[orderIndex].status = 'rejected';
    saveData();
    updateUI();
    renderAdminOrders();
}

// ======= Admin Inventory CRUD & Drag Drop Logic =======
function renderAdminInventory() {
    adminInvList.innerHTML = inventory.map((eq, index) => {
        const rentItems = eq.rentDetails.map(r => `
            <div class="admin-rent-item">
                <div class="flex-row">
                    <input type="text" class="glass-input" value="${r.userName}" style="width: 80px; padding: 2px" onchange="editRentDetail('${eq.id}', '${r.userName}', this.value, ${r.qty}, this)">
                    <span style="font-size:0.8rem">x</span>
                    <input type="number" class="glass-input" value="${r.qty}" min="1" style="width: 50px; padding: 2px" onchange="editRentDetail('${eq.id}', '${r.userName}', '${r.userName}', this.value, this)">
                </div>
                <input type="text" class="remark-input" placeholder="管理員備註..." value="${r.remark || ''}" 
                    onfocus="this.classList.add('note-editing'); this.classList.remove('note-saved');"
                    onblur="updateRentRemark('${eq.id}', '${r.userName}', this)" onkeydown="if(event.key === 'Enter') this.blur();">
            </div>
        `).join('');

        return `
            <tr class="draggable-row" draggable="true" data-index="${index}">
                <td class="drag-handle" title="按住拖曳排序">≡</td>
                <td><strong>${eq.name}</strong></td>
                <td><input type="number" class="glass-input eq-qty-input" value="${eq.total}" min="0" onchange="updateEqQty('${eq.id}', 'total', this.value, '${eq.total}')"></td>
                <td><input type="number" class="glass-input eq-qty-input" value="${eq.available}" min="0" onchange="updateEqQty('${eq.id}', 'available', this.value)"></td>
                <td><div class="admin-rent-list">${rentItems || '-'}</div></td>
                <td><button type="button" class="btn btn-sm btn-delete" onclick="deleteEq('${eq.id}')">刪除</button></td>
            </tr>
        `;
    }).join('');
    
    setupDragAndDrop();
}

function setupDragAndDrop() {
    const rows = document.querySelectorAll('.draggable-row');
    let draggedIndex = null;

    rows.forEach(row => {
        row.addEventListener('dragstart', function(e) {
            draggedIndex = parseInt(this.dataset.index);
            e.dataTransfer.effectAllowed = 'move';
            // Use setTimeout to allow visual drag image generation before applying style
            setTimeout(() => this.classList.add('dragging'), 0);
        });

        row.addEventListener('dragover', function(e) {
            e.preventDefault(); // Necessary to allow dropping
            this.classList.add('drag-over');
            e.dataTransfer.dropEffect = 'move';
        });

        row.addEventListener('dragleave', function() {
            this.classList.remove('drag-over');
        });

        row.addEventListener('drop', function(e) {
            e.preventDefault();
            this.classList.remove('drag-over');
            const targetIndex = parseInt(this.dataset.index);
            
            if (draggedIndex !== null && draggedIndex !== targetIndex) {
                // Reorder array
                const item = inventory.splice(draggedIndex, 1)[0];
                inventory.splice(targetIndex, 0, item);
                saveData();
                renderAdminInventory(); // re-render table
                updateUI(); // re-render grid
            }
        });

        row.addEventListener('dragend', function() {
            this.classList.remove('dragging');
            rows.forEach(r => r.classList.remove('drag-over'));
        });
    });
}

// Modifying quantities
function updateEqQty(eqId, field, newValue, oldValue = null) {
    const eq = inventory.find(i => i.id === eqId);
    if (!eq) return;
    const newValInt = parseInt(newValue, 10);
    if (isNaN(newValInt) || newValInt < 0) return;

    if (field === 'total' && oldValue !== null) {
        const delta = newValInt - parseInt(oldValue, 10);
        eq.total = newValInt;
        let newAvailable = eq.available + delta;
        eq.available = Math.max(0, Math.min(newAvailable, eq.total));
    } else if (field === 'available') {
        if (newValInt > eq.total) return alert("可用不可超過總數！");
        eq.available = newValInt;
    }
    saveData();
    updateUI();
    renderAdminInventory();
}

function updateRentRemark(eqId, userName, element) {
    const newRemark = element.value;
    const eq = inventory.find(i => i.id === eqId);
    const rent = eq?.rentDetails.find(r => r.userName === userName);
    if (rent && rent.remark !== newRemark.trim()) { 
        rent.remark = newRemark.trim(); 
        saveData(); 
        updateUI(); 
        element.classList.replace('note-editing', 'note-saved');
    } else {
        element.classList.remove('note-editing');
    }
}

function deleteEq(eqId) {
    const eq = inventory.find(i => i.id === eqId);
    if (eq && eq.available < eq.total) return alert("警告：禁止刪除有借出紀錄的設備！");
    if (window.confirm("確定刪除此設備？")) {
        inventory = inventory.filter(i => i.id !== eqId);
        saveData(); updateUI(); renderAdminInventory();
    }
}

function editRentDetail(eqId, oldUserName, newUserName, newQty, element) {
    newQty = parseInt(newQty, 10);
    if (isNaN(newQty) || newQty <= 0) return renderAdminInventory();

    const eq = inventory.find(i => i.id === eqId);
    if (!eq) return;

    const rentIndex = eq.rentDetails.findIndex(r => r.userName === oldUserName);
    if (rentIndex === -1) return;
    const oldQty = eq.rentDetails[rentIndex].qty;

    if (!window.confirm("確定要修改租借紀錄嗎？這將會影響現有的庫存數據計算")) {
        return renderAdminInventory(); 
    }

    const qtyDiff = newQty - oldQty;
    if (eq.available - qtyDiff < 0) {
        alert("總租借數量超過設備總庫存！");
        return renderAdminInventory();
    }

    eq.rentDetails[rentIndex].userName = newUserName;
    eq.rentDetails[rentIndex].qty = newQty;
    eq.available -= qtyDiff;
    
    saveData();
    updateUI();
    renderAdminInventory();
}

// Add new via form
addEqForm.addEventListener('submit', function(e) {
    e.preventDefault();
    const name = document.getElementById('add-eq-name').value;
    const qty = parseInt(document.getElementById('add-eq-qty').value, 10);
    inventory.push({ id: 'eq_' + Date.now(), name, total: qty, available: qty, rentDetails: [] });
    saveData(); updateUI(); renderAdminInventory();
    addEqForm.reset();
});

// ======= CSV Import & Export =======
function exportCSV() {
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF"; // BOM for excel utf8
    csvContent += "ID,設備名稱,總數量,可用數量\n";
    inventory.forEach(eq => {
        csvContent += `${eq.id},${eq.name},${eq.total},${eq.available}\n`;
    });
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `nexus_inventory_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
}

function downloadCSVTemplate() {
    const d = new Date();
    const YYYYMMDD = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const csvContent = "data:text/csv;charset=utf-8,\uFEFFID,設備名稱,總數量,可用數量\n,新增測試設備,10,10\n,投影機B,2,2";
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `設備清單模板_${YYYYMMDD}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
}

// Drag & Drop to upload CSV
csvUploadZone.addEventListener('click', () => csvFileInput.click());
['dragenter', 'dragover'].forEach(evt => {
    csvUploadZone.addEventListener(evt, (e) => { e.preventDefault(); csvUploadZone.classList.add('dragover'); });
});
['dragleave', 'drop'].forEach(evt => {
    csvUploadZone.addEventListener(evt, (e) => { e.preventDefault(); csvUploadZone.classList.remove('dragover'); });
});
csvUploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.name.endsWith('.csv')) processCSVFile(file);
    else alert("請上傳 .csv 格式的檔案！");
});
csvFileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) processCSVFile(e.target.files[0]);
    csvFileInput.value = ''; // reset so same file triggers change again
});

function processCSVFile(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result;
        // Simple CSV parser ignoring commas inside quotes for now, assuming well-formed template
        const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        if (lines.length <= 1) return alert("檔案無有效資料列！");
        
        let importedCount = 0;
        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',');
            if (cols.length >= 4) {
                const id = cols[0].trim() || 'eq_imp_' + Date.now() + '_' + i;
                const name = cols[1].trim();
                const total = parseInt(cols[2], 10);
                const available = parseInt(cols[3], 10);
                
                if (name && !isNaN(total)) {
                    // Check duplicate ID
                    const existingIdx = inventory.findIndex(eq => eq.id === id);
                    if (existingIdx > -1) {
                        // Merge or skip (let's replace totals for existing, but ensure available constraint)
                        inventory[existingIdx].name = name;
                        inventory[existingIdx].total = total;
                        inventory[existingIdx].available = Math.max(0, Math.min(available, total));
                    } else {
                        inventory.push({ id, name, total, available: Math.max(0, Math.min(available, total)), rentDetails: [] });
                    }
                    importedCount++;
                }
            }
        }
        saveData(); updateUI(); renderAdminInventory();
        alert(`成功導入/更新了 ${importedCount} 筆設備資料！`);
    };
    reader.readAsText(file);
}

// ======= Event Listeners =======
function setupEventListeners() {
    roleSelect.addEventListener('change', (e) => { currentRole = e.target.value; updateUI(); });
    searchEq.addEventListener('input', () => updateUI());
    searchUser.addEventListener('input', () => updateUI());
    reqForm.addEventListener('submit', processRequest);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModalAll();
    });
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.add('hidden');
}

function closeModalAll() {
    document.querySelectorAll('.modal-overlay').forEach(overlay => overlay.classList.add('hidden'));
}

// Boot up
window.addEventListener('DOMContentLoaded', init);
