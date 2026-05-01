// ─────────────────────────────────────────────
// Global State
// ─────────────────────────────────────────────
const API_BASE = 'http://localhost:5000/api';

let currentUser      = null;
let currentRole      = null;
let selectedRole     = null;
let reportType       = 'lost';
let adminCurrentTab  = 'all';
let userCurrentTab   = 'all';
let mediatorCurrentTab = 'pending';

// Pending reject target (mediator flow)
let rejectTargetId   = null;

// Global items cache
let items = [];

// Session persistence
function saveSession() {
    if (!currentUser || !currentRole) return;
    localStorage.setItem('lostFoundSession', JSON.stringify({
        user: currentUser,
        role: currentRole
    }));
}

function clearSession() {
    localStorage.removeItem('lostFoundSession');
}

function restoreSession() {
    try {
        const stored = localStorage.getItem('lostFoundSession');
        if (!stored) return;
        const session = JSON.parse(stored);
        if (!session?.user || !session?.role) return;

        currentUser = session.user;
        currentRole = session.role;
        selectedRole = session.role;

        document.getElementById('loginScreen').classList.add('hidden');
        if (currentRole === 'admin') {
            document.getElementById('adminDashboard').classList.remove('hidden');
            fetchItems().then(renderAdminItems);
        } else if (currentRole === 'mediator') {
            document.getElementById('mediatorDashboard').classList.remove('hidden');
            fetchItems().then(renderMediatorItems);
        } else {
            document.getElementById('userDashboard').classList.remove('hidden');
            document.getElementById('userEmail').textContent = '👨‍🎓 ' + currentUser.firstName + ' ' + currentUser.lastName;
            fetchItems().then(renderUserItems);
        }
    } catch (error) {
        console.error('Restore session failed:', error);
        clearSession();
    }
}

window.addEventListener('beforeunload', (e) => {
    if (currentUser) {
        e.preventDefault();
        e.returnValue = '';
    }
});

// ─────────────────────────────────────────────
// API Functions
// ─────────────────────────────────────────────
async function fetchItems() {
    try {
        const response = await fetch(`${API_BASE}/items`);
        if (!response.ok) throw new Error('Failed to fetch items');
        items = await response.json();
        return items;
    } catch (error) {
        console.error('Error fetching items:', error);
        showNotification('Failed to load data. Please refresh the page.', 'admin');
        return [];
    }
}

async function createItem(itemData) {
    try {
        const body = new FormData();
        Object.entries(itemData).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                body.append(key, value);
            }
        });

        const response = await fetch(`${API_BASE}/items`, {
            method: 'POST',
            body
        });
        if (!response.ok) throw new Error('Failed to create item');
        const newItem = await response.json();
        items.unshift(newItem);
        return newItem;
    } catch (error) {
        console.error('Error creating item:', error);
        throw error;
    }
}

async function updateItem(id, updateData) {
    try {
        const response = await fetch(`${API_BASE}/items/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updateData)
        });
        if (!response.ok) throw new Error('Failed to update item');
        const updatedItem = await response.json();
        const index = items.findIndex(item => item._id === id);
        if (index !== -1) {
            items[index] = updatedItem;
        }
        return updatedItem;
    } catch (error) {
        console.error('Error updating item:', error);
        throw error;
    }
}

async function deleteItemAPI(id) {
    try {
        const response = await fetch(`${API_BASE}/items/${id}`, {
            method: 'DELETE'
        });
        if (!response.ok) throw new Error('Failed to delete item');
        items = items.filter(item => item._id !== id);
        return true;
    } catch (error) {
        console.error('Error deleting item:', error);
        throw error;
    }
}

// ─────────────────────────────────────────────
// Role Selection
// ─────────────────────────────────────────────
function selectRole(role, evt) {
    selectedRole = role;
    document.querySelectorAll('.role-card').forEach(c => c.classList.remove('selected'));
    const card = evt?.target?.closest('.role-card');
    if (card) card.classList.add('selected');
}

// ─────────────────────────────────────────────
// Login
// ─────────────────────────────────────────────
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    if (!selectedRole) {
        alert('Please select a role (Admin / Mediator / Student)');
        return;
    }

    if (!email || !password) {
        alert('Please enter both email and password');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Login failed');
        }

        // Check if the logged-in user's role matches the selected role
        if (data.user.role !== selectedRole) {
            alert(`This email is registered as ${data.user.role}, but you selected ${selectedRole}. Please select the correct role.`);
            return;
        }

        // Fetch items from API
        await fetchItems();

        currentUser = data.user;
        currentRole = data.user.role;
        saveSession();

        document.getElementById('loginScreen').classList.add('hidden');

        if (currentRole === 'admin') {
            document.getElementById('adminDashboard').classList.remove('hidden');
            renderAdminItems();
        } else if (currentRole === 'mediator') {
            document.getElementById('mediatorDashboard').classList.remove('hidden');
            renderMediatorItems();
        } else {
            document.getElementById('userDashboard').classList.remove('hidden');
            document.getElementById('userEmail').textContent = '👨‍🎓 ' + data.user.firstName + ' ' + data.user.lastName;
            renderUserItems();
        }
    } catch (error) {
        console.error('Login error:', error);
        alert('Login failed: ' + error.message);
    }
});

// ─────────────────────────────────────────────
// Logout
// ─────────────────────────────────────────────
function logout() {
    currentUser = null;
    currentRole = null;
    selectedRole = null;

    closeRejectModal();
    hideReportForm();

    ['adminDashboard','mediatorDashboard','userDashboard'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });

    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('loginForm').reset();
    document.querySelectorAll('.role-card').forEach(c => c.classList.remove('selected'));
    document.getElementById('loginEmail').value = '';
    document.getElementById('loginPassword').value = '';
    clearSession();

    // Reset dashboard filters and tabs for a clean login state.
    adminCurrentTab = 'all';
    userCurrentTab = 'all';
    mediatorCurrentTab = 'pending';

    document.querySelectorAll('#adminDashboard .tab, #mediatorDashboard .tab, #userDashboard .tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('#adminDashboard .tab:first-child, #mediatorDashboard .tab:first-child, #userDashboard .tab:first-child').forEach(t => t.classList.add('active'));

    document.querySelectorAll('#adminSearch, #userSearch, #mediatorSearch').forEach(input => {
        if (input) input.value = '';
    });
    document.querySelectorAll('#adminCategoryFilter, #userCategoryFilter, #mediatorCategoryFilter').forEach(select => {
        if (select) select.value = '';
    });

    const userEmailBadge = document.getElementById('userEmail');
    if (userEmailBadge) userEmailBadge.textContent = '👨‍🎓 Student';
}

// ─────────────────────────────────────────────
// Notifications
// ─────────────────────────────────────────────
function showNotification(message, role = 'admin') {
    const ids = { admin: 'notification', mediator: 'mediatorNotification', user: 'userNotification' };
    const notif = document.getElementById(ids[role] || 'notification');
    notif.textContent = message;
    notif.classList.add('show');
    setTimeout(() => notif.classList.remove('show'), 3500);
}

// ─────────────────────────────────────────────
// Tab switching
// ─────────────────────────────────────────────
function switchAdminTab(tab, evt) {
    adminCurrentTab = tab;
    document.querySelectorAll('#adminDashboard .tab').forEach(t => t.classList.remove('active'));
    const target = evt?.currentTarget || evt?.target;
    if (target) target.classList.add('active');
    renderAdminItems();
}

function switchUserTab(tab, evt) {
    userCurrentTab = tab;
    document.querySelectorAll('#userDashboard .tab').forEach(t => t.classList.remove('active'));
    const target = evt?.currentTarget || evt?.target;
    if (target) target.classList.add('active');
    renderUserItems();
}

function switchMediatorTab(tab, evt) {
    mediatorCurrentTab = tab;
    document.querySelectorAll('#mediatorDashboard .tab').forEach(t => t.classList.remove('active'));
    const target = evt?.currentTarget || evt?.target;
    if (target) target.classList.add('active');
    renderMediatorItems();
}

// Filters
function filterAdminItems()    { renderAdminItems(); }
function filterUserItems()     { renderUserItems(); }
function filterMediatorItems() { renderMediatorItems(); }

// ─────────────────────────────────────────────
// MEDIATOR RENDER
// ─────────────────────────────────────────────
function renderMediatorItems() {
    const grid      = document.getElementById('mediatorItemsGrid');
    const search    = document.getElementById('mediatorSearch').value.toLowerCase();
    const category  = document.getElementById('mediatorCategoryFilter').value;

    // Mediator only sees items based on mediatorStatus tab
    const statusMap = { pending: 'pending', approved: 'approved', rejected: 'rejected' };
    const wantedStatus = statusMap[mediatorCurrentTab];

    let filtered = items.filter(item => {
        if (item.mediatorStatus !== wantedStatus) return false;
        const matchSearch = item.name.toLowerCase().includes(search) ||
                            item.description.toLowerCase().includes(search) ||
                            item.location.toLowerCase().includes(search);
        const matchCat = !category || item.category === category;
        return matchSearch && matchCat;
    });

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">${mediatorCurrentTab === 'pending' ? '🎉' : '📭'}</div>
                <p>${mediatorCurrentTab === 'pending' ? 'No pending reports — all clear!' : 'Nothing here yet'}</p>
            </div>`;
        updateMediatorStats();
        return;
    }

    grid.innerHTML = filtered.map(item => `
        <div class="item-card ${item.mediatorStatus === 'rejected' ? 'card-rejected' : ''}">
            <div class="item-header">
                <span class="item-status status-${item.status}">${item.status.toUpperCase()}</span>
                <span class="item-status status-mediator-${item.mediatorStatus}">
                    ${item.mediatorStatus === 'pending'  ? '⏳ PENDING'  :
                      item.mediatorStatus === 'approved' ? '✅ FORWARDED' :
                      '❌ REJECTED'}
                </span>
            </div>
            <div class="item-title">${item.name}</div>
            <div class="item-details">📦 ${item.category}</div>
            <div class="item-details">${item.description}</div>
            <div class="item-details">📅 ${item.date}</div>
            <div class="item-location">📍 ${item.location}</div>
            <div class="item-details" style="margin-top:8px;">👤 ${item.contact}</div>

            ${item.proof ? `
            <div class="item-actions">
            <a href="${item.proof}" target="_blank" class="btn btn-small btn-primary">
            📄 View Proof
            </a>
            </div>` : ''}
            ${item.phone ? `<div class="item-details">📞 ${item.phone}</div>` : ''}
            ${item.rejectionReason ? `
                <div class="rejection-reason-box">
                    <strong>Rejection reason:</strong> ${item.rejectionReason}
                </div>` : ''}

            ${item.mediatorStatus === 'pending' ? `
            <div class="admin-actions mediator-actions">
                <button class="btn btn-secondary btn-small" onclick="mediatorForward('${item._id}')">
                    ✅ Forward to Admin
                </button>
                <button class="btn btn-danger btn-small" onclick="openRejectModal('${item._id}')">
                    ❌ Reject
                </button>
            </div>` : ''}
        </div>
    `).join('');

    updateMediatorStats();
}

// ─────────────────────────────────────────────
// MEDIATOR ACTIONS
// ─────────────────────────────────────────────

// Forward a report to Admin (marks it as 'pending' for admin, 'approved' for mediator)
async function mediatorForward(id) {
    try {
        const item = items.find(i => i._id === id);
        if (!item) return;

        await updateItem(id, {
            mediatorStatus: 'approved',
            itemStatus: 'pending'   // now visible to admin as pending
        });

        showNotification(`"${item.name}" forwarded to Admin for review ✅`, 'mediator');
        renderMediatorItems();
    } catch (error) {
        showNotification('Failed to forward item. Please try again.', 'mediator');
    }
}

// Open reject modal
function openRejectModal(id) {
    rejectTargetId = id;
    document.getElementById('rejectReason').value = '';
    document.querySelectorAll('.reason-chip').forEach(c => c.classList.remove('active'));
    document.getElementById('rejectModal').classList.add('active');
}

function closeRejectModal() {
    rejectTargetId = null;
    document.getElementById('rejectModal').classList.remove('active');
}

// About modal functions
function openAboutModal() {
    document.getElementById('aboutModal').classList.add('active');
}

function closeAboutModal() {
    document.getElementById('aboutModal').classList.remove('active');
}

function selectReason(chip) {
    document.querySelectorAll('.reason-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    document.getElementById('rejectReason').value = chip.textContent;
}

async function confirmReject() {
    const reason = document.getElementById('rejectReason').value.trim();
    if (!reason) {
        alert('Please select or enter a rejection reason.');
        return;
    }

    try {
        const item = items.find(i => i._id === rejectTargetId);
        if (!item) return;

        await updateItem(rejectTargetId, {
            mediatorStatus: 'rejected',
            itemStatus: 'mediator_rejected',
            rejectionReason: reason
        });

        closeRejectModal();
        showNotification(`"${item.name}" rejected — student notified ❌`, 'mediator');
        renderMediatorItems();
    } catch (error) {
        showNotification('Failed to reject item. Please try again.', 'mediator');
    }
}

// Mediator stats
function updateMediatorStats() {
    document.getElementById('mediatorPending').textContent  = items.filter(i => i.mediatorStatus === 'pending').length;
    document.getElementById('mediatorApproved').textContent = items.filter(i => i.mediatorStatus === 'approved').length;
    document.getElementById('mediatorRejected').textContent = items.filter(i => i.mediatorStatus === 'rejected').length;
}

// ─────────────────────────────────────────────
// ADMIN RENDER
// ─────────────────────────────────────────────
function renderAdminItems() {
    const grid     = document.getElementById('adminItemsGrid');
    const search   = document.getElementById('adminSearch').value.toLowerCase();
    const category = document.getElementById('adminCategoryFilter').value;

    // Admin sees all except mediator-rejected items
    let filtered = items.filter(item => {
        if (item.mediatorStatus === 'rejected') return false; // hidden from admin

        const matchTab =
            adminCurrentTab === 'all' ||
            (adminCurrentTab === 'pending'  && item.itemStatus === 'pending')  ||
            (adminCurrentTab === 'active'   && item.itemStatus === 'active')   ||
            (adminCurrentTab === 'returned' && item.itemStatus === 'returned');

        const matchSearch =
            item.name.toLowerCase().includes(search) ||
            item.description.toLowerCase().includes(search) ||
            item.location.toLowerCase().includes(search);

        const matchCat = !category || item.category === category;
        return matchTab && matchSearch && matchCat;
    });

    if (filtered.length === 0) {
        grid.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📭</div><p>No reports found</p></div>';
        updateAdminStats();
        return;
    }

    grid.innerHTML = filtered.map(item => `
        <div class="item-card">
            <div class="item-header">
                <span class="item-status status-${item.status}">${item.status.toUpperCase()}</span>
                <span class="item-status status-${item.itemStatus}">${item.itemStatus.toUpperCase()}</span>
            </div>
            <div class="item-title">${item.name}</div>
            <div class="item-details">📦 ${item.category}</div>
            <div class="item-details">${item.description}</div>
            <div class="item-details">📅 ${item.date}</div>
            <div class="item-location">📍 ${item.location}</div>
            <div class="item-details" style="margin-top:8px;">👤 ${item.contact}</div>
            ${item.phone ? `<div class="item-details">📞 ${item.phone}</div>` : ''}
            <div class="admin-actions">
                ${item.itemStatus === 'pending' ? `
                    <button class="btn btn-secondary btn-small" onclick="approveItem('${item._id}')">✅ Approve</button>
                    <button class="btn btn-danger btn-small"    onclick="rejectItem('${item._id}')">❌ Reject</button>` : ''}
                ${item.itemStatus === 'active' ? `
                    <button class="btn btn-primary btn-small" onclick="markReturned('${item._id}')">✓ Mark Returned</button>` : ''}
                <button class="btn btn-danger btn-small" onclick="deleteItem('${item._id}')">🗑️ Delete</button>
            </div>
            ${item.proof ? `
            <div class="item-actions">
                <a href="${item.proof}" target="_blank" class="btn btn-small btn-primary">
                    📄 View Proof
                </a>
            </div>` : ''}
        </div>
    `).join('');

    updateAdminStats();
}

// ─────────────────────────────────────────────
// ADMIN ACTIONS
// ─────────────────────────────────────────────
async function approveItem(id) {
    try {
        await updateItem(id, { itemStatus: 'active' });
        showNotification('Item approved ✅', 'admin');
        renderAdminItems();
    } catch (error) {
        showNotification('Failed to approve item. Please try again.', 'admin');
    }
}

async function rejectItem(id) {
    if (!confirm('Reject this report?')) return;
    try {
        await deleteItemAPI(id);
        showNotification('Report rejected and removed', 'admin');
        renderAdminItems();
    } catch (error) {
        showNotification('Failed to reject item. Please try again.', 'admin');
    }
}

async function markReturned(id) {
    try {
        await updateItem(id, { itemStatus: 'returned' });
        showNotification('Item marked as returned 🎉', 'admin');
        renderAdminItems();
    } catch (error) {
        showNotification('Failed to mark item as returned. Please try again.', 'admin');
    }
}

async function deleteItem(id) {
    if (!confirm('Delete this report?')) return;
    try {
        await deleteItemAPI(id);
        showNotification('Report deleted', 'admin');
        renderAdminItems();
    } catch (error) {
        showNotification('Failed to delete item. Please try again.', 'admin');
    }
}

function updateAdminStats() {
    // Admin stats exclude mediator-rejected
    const visible = items.filter(i => i.mediatorStatus !== 'rejected');
    document.getElementById('adminTotalItems').textContent = visible.length;
    document.getElementById('adminPending').textContent    = visible.filter(i => i.itemStatus === 'pending').length;
    document.getElementById('adminReturned').textContent   = visible.filter(i => i.itemStatus === 'returned').length;
    document.getElementById('adminActive').textContent     = visible.filter(i => i.itemStatus === 'active').length;
}

// ─────────────────────────────────────────────
// USER RENDER
// ─────────────────────────────────────────────
function renderUserItems() {
    const grid     = document.getElementById('userItemsGrid');
    const search   = document.getElementById('userSearch').value.toLowerCase();
    const category = document.getElementById('userCategoryFilter').value;

    let filtered = items.filter(item => {
        if (userCurrentTab === 'myReports') {
            // Show only pending/rejected items (hide once approved)
            return item.reportedBy === currentUser.email && item.itemStatus !== 'active';
        }
        // Public view: only mediator-approved + admin-active
        if (item.itemStatus !== 'active') {
            if (item.reportedBy !== currentUser.email) return false;
        }
        const matchTab =
            userCurrentTab === 'all' ||
            (userCurrentTab === 'lost'  && item.status === 'lost')  ||
            (userCurrentTab === 'found' && item.status === 'found');
        const matchSearch =
            item.name.toLowerCase().includes(search) ||
            item.description.toLowerCase().includes(search) ||
            item.location.toLowerCase().includes(search);
        const matchCat = !category || item.category === category;
        return matchTab && matchSearch && matchCat;
    });

    if (filtered.length === 0) {
        grid.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📭</div><p>No items found</p></div>';
        updateUserStats();
        return;
    }

    grid.innerHTML = filtered.map(item => {
        const isMyReport        = item.reportedBy === currentUser.email;
        const showContactButton = !isMyReport && item.itemStatus === 'active';

        // Status message for my reports
        let statusMsg = '';
        if (isMyReport && userCurrentTab === 'myReports') {
            if (item.mediatorStatus === 'rejected') {
                statusMsg = `<div class="item-details status-msg rejected-msg">❌ Rejected by Mediator: <em>${item.rejectionReason}</em></div>`;
            } else if (item.mediatorStatus === 'pending') {
                statusMsg = `<div class="item-details status-msg pending-msg">🧑‍⚖️ Under Mediator Review</div>`;
            } else if (item.itemStatus === 'pending') {
                statusMsg = `<div class="item-details status-msg warn-msg">⏳ Awaiting Admin Approval</div>`;
            } else if (item.itemStatus === 'returned') {
                statusMsg = `<div class="item-details status-msg success-msg">✅ Item Returned!</div>`;
            } else {
                statusMsg = `<div class="item-details status-msg info-msg">✓ Active & Visible</div>`;
            }
        }

        return `
            <div class="item-card">
                <div class="item-header">
                    <span class="item-status status-${item.status}">${item.status.toUpperCase()}</span>
                    ${isMyReport ? `<span class="item-status status-${item.itemStatus}">${item.itemStatus.replace('_',' ').toUpperCase()}</span>` : ''}
                </div>
                <div class="item-title">${item.name}</div>
                <div class="item-details">📦 ${item.category}</div>
                <div class="item-details">${item.description}</div>
                <div class="item-details">📅 ${item.date}</div>
                <div class="item-location">📍 ${item.location}</div>
                ${showContactButton ? `
                    <div class="item-actions">
                        <button class="btn btn-primary btn-small" onclick="contactOwner('${item.contact}')">📧 Contact Owner</button>
                    </div>` : ''}

                ${item.proof ? `
                <div class="item-actions">
                    <a href="${item.proof}" target="_blank" class="btn btn-small btn-primary">
                        📄 View Proof
                    </a>
                </div>` : ''}
                ${statusMsg}
            </div>
        `;
    }).join('');

    updateUserStats();
}

function updateUserStats() {
    document.getElementById('userMyReports').textContent    = items.filter(i => i.reportedBy === currentUser.email).length;
    document.getElementById('userTotalActive').textContent  = items.filter(i => i.itemStatus === 'active').length;
    document.getElementById('userRecentReturns').textContent = items.filter(i => i.itemStatus === 'returned').length;
}

// ─────────────────────────────────────────────
// Contact
// ─────────────────────────────────────────────
function contactOwner(email) {
    alert(`Contact the owner at: ${email}\n\nSend them an email to arrange pickup!`);
}

// ─────────────────────────────────────────────
// Report Modal
// ─────────────────────────────────────────────
function toggleReportForm(type) {
    reportType = type;
    document.getElementById('formTitle').textContent = type === 'lost' ? 'Report Lost Item' : 'Report Found Item';
    document.getElementById('reportFormContainer').classList.toggle('hidden');
    document.getElementById('date').value = new Date().toISOString().split('T')[0];
}

function hideReportForm() {
    document.getElementById('reportFormContainer').classList.add('hidden');
    document.getElementById('reportForm').reset();
}

document.getElementById('reportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!currentUser || currentRole !== 'student') {
        alert('Your session is no longer active. Please login again to submit a report.');
        logout();
        return;
    }

    const proofFile = document.getElementById('proofFile').files[0];
    const newItemData = {
        status: reportType,
        itemStatus: 'pending',   // starts at mediator queue
        mediatorStatus: 'pending',
        name: document.getElementById('itemName').value,
        category: document.getElementById('category').value,
        description: document.getElementById('description').value,
        location: document.getElementById('location').value,
        date: document.getElementById('date').value,
        contact: currentUser.email,
        phone: document.getElementById('contactPhone').value,
        reportedBy: currentUser.email,
        rejectionReason: '',
        proof: proofFile || ''
    };

    try {
        await createItem(newItemData);
        hideReportForm();
        renderUserItems();
    } catch (error) {
        showNotification('Failed to submit report. Please try again.', 'user');
    }
});

restoreSession();
