// Seed data from HAR captures — mutated in-memory at runtime

const orgs = {
  'a120935f-2cb3-426f-bf7b-22375c99dd67': {
    id: 'a120935f-2cb3-426f-bf7b-22375c99dd67',
    externalKeys: { addExternalKeyToOrg: 'someValue' },
    name: 'Another test org edit',
    stores: ['alex_test_store'],
    status: 'ACTIVE',
    parentOrgId: null,
    legalName: '',
    efxId: null, efxIds: [],
    mfaOptions: ['EMAIL'],
    ipRangesAllowed: [],
    address: [{ type: 'ORG', address: { addressLine1: '123 Myrtle Walk edit', addressLine2: '', city: 'Atlanta', region: 'GA', postalCode: '30317', country: 'USA' } }],
    assignEfxId: false, autoResolveEntitlements: false, tempEfxId: null,
    type: 'DIRECT', resellerSettings: null, productAssignments: null,
    metaInfo: { createdTime: '2026-03-27T23:35:48.350Z', createdBy: { userId: null, username: null }, lastModifiedTime: null, lastModifiedBy: { userId: null, username: null } },
    billingStatus: {}, isShared: false
  },
  'da654e96-23da-44be-916a-80ed94d839cc': {
    id: 'da654e96-23da-44be-916a-80ed94d839cc',
    externalKeys: {},
    name: 'child organization',
    stores: ['alex_test_store'],
    status: 'ACTIVE',
    parentOrgId: 'a120935f-2cb3-426f-bf7b-22375c99dd67',
    legalName: '',
    efxId: null, efxIds: null,
    mfaOptions: ['EMAIL'],
    ipRangesAllowed: null,
    address: [{ type: 'ORG', address: { addressLine1: 'One Atlantic Center', addressLine2: '1201 W Peachtree St NE', city: 'Atlanta', region: 'GA', postalCode: '30309', country: 'US' } }],
    assignEfxId: false, autoResolveEntitlements: false, tempEfxId: null,
    type: 'DIRECT', resellerSettings: null, productAssignments: null,
    metaInfo: { createdTime: '2026-03-27T23:39:34.490Z', createdBy: { userId: null, username: null }, lastModifiedTime: null, lastModifiedBy: { userId: null, username: null } },
    billingStatus: {}, isShared: false
  },
  '84d0a1db-37fc-46b4-bb74-e766c4306db3': {
    id: '84d0a1db-37fc-46b4-bb74-e766c4306db3',
    externalKeys: {},
    name: 'Tester Inc',
    stores: ['alex_test_store'],
    status: 'ACTIVE',
    parentOrgId: null,
    legalName: '',
    efxId: null, efxIds: null,
    mfaOptions: ['EMAIL'],
    ipRangesAllowed: [],
    address: [{ type: 'ORG', address: { addressLine1: '123 Myrtle Walk', addressLine2: '456 suite', city: 'Atlanta', region: 'GA', postalCode: '30318', country: 'US' } }],
    assignEfxId: false, autoResolveEntitlements: false, tempEfxId: null,
    type: 'DIRECT', resellerSettings: null, productAssignments: null,
    metaInfo: { createdTime: '2026-03-28T14:20:23.018Z', createdBy: { userId: null, username: null }, lastModifiedTime: null, lastModifiedBy: { userId: null, username: null } },
    billingStatus: {}, isShared: false
  },
  'a56fa147-db3f-4a23-aecb-1c0375cd0e4a': {
    id: 'a56fa147-db3f-4a23-aecb-1c0375cd0e4a',
    externalKeys: {},
    name: 'Tester Inc Child Org',
    stores: ['alex_test_store'],
    status: 'ACTIVE',
    parentOrgId: '84d0a1db-37fc-46b4-bb74-e766c4306db3',
    legalName: '',
    efxId: null, efxIds: null,
    mfaOptions: ['EMAIL'],
    ipRangesAllowed: [],
    address: [{ type: 'ORG', address: { addressLine1: 'Myrtle Walk', addressLine2: '', city: 'Atlanta', region: 'GA', postalCode: '30318', country: 'US' } }],
    assignEfxId: false, autoResolveEntitlements: false, tempEfxId: null,
    type: 'DIRECT', resellerSettings: null, productAssignments: null,
    metaInfo: { createdTime: '2026-03-28T14:20:50.199Z', createdBy: { userId: null, username: null }, lastModifiedTime: null, lastModifiedBy: { userId: null, username: null } },
    billingStatus: {}, isShared: false
  }
};

// orgId -> userId[]
const orgMembers = {
  'a120935f-2cb3-426f-bf7b-22375c99dd67': ['c40fa757-5c07-4440-a852-4cc55070dcaa'],
  'da654e96-23da-44be-916a-80ed94d839cc': [],
  '84d0a1db-37fc-46b4-bb74-e766c4306db3': [],
  'a56fa147-db3f-4a23-aecb-1c0375cd0e4a': []
};

const users = {
  'c40fa757-5c07-4440-a852-4cc55070dcaa': {
    userId: 'c40fa757-5c07-4440-a852-4cc55070dcaa',
    username: 'corneliabherman@gmail.com',
    email: 'corneliabherman@gmail.com',
    type: 'EXTERNAL',
    status: 'INVITATION_SENT',
    firstName: 'Cornelia',
    middleName: null,
    lastName: 'Herman',
    fullName: 'Cornelia Herman',
    defaultLanguage: 'en-US',
    city: null, region: null, country: 'US',
    scrambleEnabled: false,
    roles: ['external-administrator'],
    orgUserStatus: 'ACTIVE',
    lastSignIn: null,
    metaInfo: { createdTime: '2026-03-27T23:38:52.116Z', createdBy: { userId: 'c7f0b004-0502-4840-a776-6d5525010dc1', username: null }, lastModifiedTime: '2026-03-27T23:39:34.951Z', lastModifiedBy: { userId: null, username: null } },
    federated: null, timeZone: null, preferences: null, contact: null,
    groups: ['6be47ad0-1a0b-44c1-920d-bfa67c716c94'],
    nationalIdentifier: null
  }
};

// orgId -> groupId -> group
const groups = {
  'a120935f-2cb3-426f-bf7b-22375c99dd67': {
    '6be47ad0-1a0b-44c1-920d-bfa67c716c94': {
      id: '6be47ad0-1a0b-44c1-920d-bfa67c716c94',
      name: 'A test group edit',
      description: 'A test group edit',
      members: ['c40fa757-5c07-4440-a852-4cc55070dcaa'],
      products: [],
      externalKeys: {},
      metaInfo: { createdTime: '2026-03-27T23:38:24.447Z', createdBy: { userId: null, username: null }, lastModifiedTime: '2026-03-28T14:06:48.054Z', lastModifiedBy: { userId: 'c7f0b004-0502-4840-a776-6d5525010dc1', username: null } }
    }
  }
};

const roles = [
  { id: 'role-ext-admin', name: 'external-administrator', description: 'External Administrator', permissions: [] },
  { id: 'role-ext-user',  name: 'external-user',          description: 'External User',          permissions: [] }
];

module.exports = { orgs, orgMembers, users, groups, roles };
