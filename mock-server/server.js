const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { orgs, orgMembers, users, groups, roles } = require('./data');
const { port: PORT } = require('./config.json');

const app = express();
app.use(express.json());

// CORS — allow the Angular dev server
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  console.log(`${req.method} ${req.path}`);
  next();
});

const API = '/business/ciam-identity-management/v1';
const GW  = '/business/ciam-identity-management-ui-gateway/v1';

// ── Helpers ───────────────────────────────────────────────────────────────────

function paginate(items, page, size) {
  const p = Math.max(1, parseInt(page) || 1);
  const s = Math.max(1, parseInt(size) || 10);
  const content = items.slice((p - 1) * s, p * s);
  return {
    page: p, size: s,
    numberOfElements: content.length,
    totalElements: items.length,
    totalPages: Math.ceil(items.length / s) || 1,
    sort: 'name', order: 'ASC',
    content
  };
}

function now() { return new Date().toISOString(); }

function notFound(res, msg) {
  return res.status(404).json({
    efxErrorCode: '404.00',
    description: 'Please refer to additionalErrorDetails',
    additionalErrorDetails: { httpStatus: 'NOT_FOUND', serviceErrors: [{ code: '404 NOT_FOUND', message: msg }] }
  });
}

// ── GATEWAY: org search ───────────────────────────────────────────────────────

app.get(`${GW}/views/orgs-search/orgs-data`, (req, res) => {
  const { searchTerm = '', page = 1, size = 10 } = req.query;
  const term = String(searchTerm).toLowerCase();
  const matches = Object.values(orgs)
    .filter(o => !term || o.name.toLowerCase().includes(term))
    .map(o => ({
      id: o.id,
      name: o.name,
      legalName: o.legalName,
      tempEfxId: o.tempEfxId,
      efxIds: o.efxIds,
      address: o.address,
      createdTime: o.metaInfo.createdTime,
      parentOrg: o.parentOrgId ? [{ id: o.parentOrgId, name: (orgs[o.parentOrgId] || {}).name }] : [],
      hasChildren: Object.values(orgs).some(c => c.parentOrgId === o.id)
    }));
  const result = paginate(matches, page, size);
  result.sort = 'name';
  res.json(result);
});

// ── GATEWAY: groups ───────────────────────────────────────────────────────────

app.get(`${GW}/:orgId/groups`, (req, res) => {
  const { orgId } = req.params;
  const { page = 1, size = 10, search = '' } = req.query;
  const term = String(search).toLowerCase();
  let items = Object.values(groups[orgId] || {}).map(g => ({
    id: g.id, name: g.name,
    userCount: (g.members || []).length,
    createdTime: g.metaInfo.createdTime,
    products: g.products
  }));
  if (term) items = items.filter(g => g.name.toLowerCase().includes(term));
  const result = paginate(items, page, size);
  result.sort = 'NAME';
  res.json(result);
});

app.put(`${GW}/:orgId/groups/:groupId/users/:userId`, (req, res) => {
  const { orgId, groupId, userId } = req.params;
  const g = (groups[orgId] || {})[groupId];
  if (!g) return notFound(res, `group_not_found: ${groupId}`);
  if (!g.members) g.members = [];
  if (!g.members.includes(userId)) g.members.push(userId);
  res.status(200).send();
});

app.get(`${GW}/:orgId/groups/:groupId`, (req, res) => {
  const { orgId, groupId } = req.params;
  const g = (groups[orgId] || {})[groupId];
  if (!g) return notFound(res, `group_not_found: ${groupId}`);
  const memberUsers = (g.members || []).map(uid => {
    const u = users[uid];
    if (!u) return null;
    return {
      id: u.userId, name: u.fullName, email: u.email,
      status: u.status, createdTime: null,
      memberOfOrgs: Object.entries(orgMembers)
        .filter(([, ids]) => ids.includes(uid))
        .map(([oid]) => oid)
    };
  }).filter(Boolean);
  res.json({ id: g.id, name: g.name, products: g.products, members: { selectAllUsers: null, users: memberUsers } });
});

// 404 — products data for group creation (not supported in this store)
app.get(`${GW}/:orgId/views/create-group/products-data`, (req, res) => {
  notFound(res, `no_group_creation_data_found for orgId: ${req.params.orgId}`);
});

// ── DIRECT API: orgs ──────────────────────────────────────────────────────────

app.post(`${API}/orgs`, (req, res) => {
  const id = uuidv4();
  orgs[id] = {
    ...req.body,
    id, externalKeys: {},
    stores: [req.query.store || 'mock_store'],
    status: 'ACTIVE', efxIds: null, ipRangesAllowed: [],
    tempEfxId: null, type: 'DIRECT',
    resellerSettings: null, productAssignments: null,
    metaInfo: { createdTime: now(), createdBy: { userId: null, username: null }, lastModifiedTime: null, lastModifiedBy: { userId: null, username: null } },
    billingStatus: {}, isShared: false
  };
  orgMembers[id] = [];
  res.status(201).setHeader('Location', `${API}/orgs/${id}`).send();
});

app.get(`${API}/orgs/:orgId`, (req, res) => {
  const o = orgs[req.params.orgId];
  if (!o) return notFound(res, `organization_not_found: ${req.params.orgId}`);
  res.json(o);
});

app.patch(`${API}/orgs/:orgId`, (req, res) => {
  const o = orgs[req.params.orgId];
  if (!o) return notFound(res, `organization_not_found: ${req.params.orgId}`);
  Object.assign(o, req.body);
  o.metaInfo.lastModifiedTime = now();
  res.status(200).send();
});

app.patch(`${API}/orgs/:orgId/external-keys`, (req, res) => {
  const o = orgs[req.params.orgId];
  if (!o) return notFound(res, `organization_not_found: ${req.params.orgId}`);
  Object.assign(o.externalKeys, req.body);
  o.metaInfo.lastModifiedTime = now();
  res.status(200).send();
});

app.get(`${API}/orgs/:orgId/entitlements`, (_req, res) => res.json([]));

// ── DIRECT API: org children ──────────────────────────────────────────────────

app.get(`${API}/orgs/:orgId/children`, (req, res) => {
  const { orgId } = req.params;
  const { page = 1, size = 10 } = req.query;
  const children = Object.values(orgs).filter(o => o.parentOrgId === orgId);
  if (children.length === 0) {
    return res.status(404).json({
      efxErrorCode: '404.00',
      additionalErrorDetails: {
        httpStatus: 'NOT_FOUND',
        serviceErrors: [{ code: '404 NOT_FOUND', message: `organization ${orgId} does not have any children` }]
      }
    });
  }
  res.json(paginate(children, page, size));
});

app.post(`${API}/orgs/:orgId/children`, (req, res) => {
  const id = uuidv4();
  orgs[id] = {
    ...req.body,
    id, externalKeys: {},
    parentOrgId: req.params.orgId,
    stores: [req.query.store || 'mock_store'],
    status: 'ACTIVE', efxIds: null, ipRangesAllowed: [],
    tempEfxId: null, type: 'DIRECT',
    resellerSettings: null, productAssignments: null,
    metaInfo: { createdTime: now(), createdBy: { userId: null, username: null }, lastModifiedTime: null, lastModifiedBy: { userId: null, username: null } },
    billingStatus: {}, isShared: false
  };
  orgMembers[id] = [];
  res.status(201).setHeader('Location', `${API}/orgs/${id}`).send();
});

// ── DIRECT API: org users ─────────────────────────────────────────────────────

app.get(`${API}/orgs/:orgId/users`, (req, res) => {
  const { orgId } = req.params;
  const { page = 1, size = 10 } = req.query;
  const ids = orgMembers[orgId] || [];
  const members = ids.map(uid => ({ ...users[uid], orgUserStatus: null })).filter(Boolean);
  res.json(paginate(members, page, size));
});

app.post(`${API}/orgs/:orgId/users`, (req, res) => {
  // Create a brand-new user and enrol them in this org
  const { orgId } = req.params;
  const id = uuidv4();
  users[id] = {
    userId: id,
    username: req.body.email,
    email: req.body.email,
    type: 'EXTERNAL',
    status: 'INVITATION_SENT',
    firstName: req.body.firstName,
    middleName: null,
    lastName: req.body.lastName,
    fullName: `${req.body.firstName} ${req.body.lastName}`,
    defaultLanguage: 'en-US',
    city: null, region: null, country: 'US',
    scrambleEnabled: false,
    roles: req.body.roles || [],
    orgUserStatus: 'ACTIVE',
    lastSignIn: null,
    metaInfo: { createdTime: now(), createdBy: { userId: null, username: null }, lastModifiedTime: null, lastModifiedBy: { userId: null, username: null } },
    federated: null, timeZone: null, preferences: null, contact: null,
    groups: [], nationalIdentifier: null
  };
  if (!orgMembers[orgId]) orgMembers[orgId] = [];
  orgMembers[orgId].push(id);
  res.status(201).send();
});

app.get(`${API}/orgs/:orgId/users/:userId`, (req, res) => {
  const u = users[req.params.userId];
  if (!u) return notFound(res, `user_not_found: ${req.params.userId}`);
  res.json(u);
});

app.post(`${API}/orgs/:orgId/users/:userId`, (req, res) => {
  // Add an existing user to an org
  const { orgId, userId } = req.params;
  if (!orgMembers[orgId]) orgMembers[orgId] = [];
  if (!orgMembers[orgId].includes(userId)) orgMembers[orgId].push(userId);
  res.status(200).send();
});

app.patch(`${API}/orgs/:orgId/users/:userId`, (req, res) => {
  const u = users[req.params.userId];
  if (!u) return notFound(res, `user_not_found: ${req.params.userId}`);
  Object.assign(u, req.body);
  u.fullName = `${u.firstName} ${u.lastName}`;
  u.metaInfo.lastModifiedTime = now();
  res.status(204).send();
});

app.patch(`${API}/orgs/:orgId/users`, (req, res) => {
  // Remove users from org
  const { orgId } = req.params;
  const { userIds = [] } = req.body;
  if (orgMembers[orgId]) {
    orgMembers[orgId] = orgMembers[orgId].filter(id => !userIds.includes(id));
  }
  res.status(200).send();
});

// ── DIRECT API: user lifecycle ────────────────────────────────────────────────

app.post(`${API}/orgs/:orgId/users/:userId/lifecycle/activate`, (req, res) => {
  if (users[req.params.userId]) users[req.params.userId].orgUserStatus = 'ACTIVE';
  res.status(200).send();
});

app.post(`${API}/orgs/:orgId/users/:userId/lifecycle/deactivate`, (req, res) => {
  if (users[req.params.userId]) users[req.params.userId].orgUserStatus = 'DEACTIVATED';
  res.status(200).send();
});

// ── DIRECT API: global user lookup + lifecycle ────────────────────────────────

app.get(`${API}/users/:userId`, (req, res) => {
  const u = users[req.params.userId];
  if (!u) return notFound(res, `user_not_found: ${req.params.userId}`);
  // Attach orgs membership
  const userOrgs = Object.entries(orgMembers)
    .filter(([, ids]) => ids.includes(req.params.userId))
    .map(([oid]) => ({ id: oid, orgUserStatus: users[req.params.userId].orgUserStatus || 'ACTIVE' }));
  res.json({ ...u, orgs: userOrgs });
});

app.post(`${API}/users/:userId/lifecycle/suspend`, (req, res) => {
  if (users[req.params.userId]) users[req.params.userId].status = 'DISABLED';
  res.status(200).send();
});

app.post(`${API}/users/:userId/lifecycle/unsuspend`, (req, res) => {
  if (users[req.params.userId]) users[req.params.userId].status = 'ENABLED';
  res.status(200).send();
});

// ── DIRECT API: org groups ────────────────────────────────────────────────────

app.get(`${API}/orgs/:orgId/groups`, (req, res) => {
  const { orgId } = req.params;
  const { page = 1, size = 10 } = req.query;
  const items = Object.values(groups[orgId] || {});
  res.json(paginate(items, page, size));
});

app.post(`${API}/orgs/:orgId/groups`, (req, res) => {
  const { orgId } = req.params;
  const id = uuidv4();
  if (!groups[orgId]) groups[orgId] = {};
  groups[orgId][id] = {
    ...req.body, id, externalKeys: {},
    metaInfo: { createdTime: now(), createdBy: { userId: null, username: null }, lastModifiedTime: null, lastModifiedBy: { userId: null, username: null } }
  };
  res.status(201).send();
});

app.put(`${API}/orgs/:orgId/groups/:groupId`, (req, res) => {
  const { orgId, groupId } = req.params;
  if (!(groups[orgId] || {})[groupId]) return notFound(res, `group_not_found: ${groupId}`);
  Object.assign(groups[orgId][groupId], req.body);
  groups[orgId][groupId].metaInfo.lastModifiedTime = now();
  res.status(204).send();
});

// ── DIRECT API: roles ─────────────────────────────────────────────────────────

app.get(`${API}/roles`, (req, res) => {
  const { page = 1, size = 100 } = req.query;
  res.json(paginate(roles, page, size));
});

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`CIAM mock server running on http://localhost:${PORT}`);
  console.log(`Serving ${Object.keys(orgs).length} orgs, ${Object.keys(users).length} users`);
});
