export const environment = {
  production: false,
  // UAT API base URL (no trailing slash)
  apiBaseUrl: 'http://localhost:3001/business/ciam-identity-management/v1',
  apiGatewayUrl: 'http://localhost:3001/business/ciam-identity-management-ui-gateway/v1',
  pingAuthUrl: 'https://login-uat.equifax.com',
  // pingClientId: '2c738c6d-2530-450c-b580-a53385397203', // QA client ID
  pingClientId: '5e635b4d-5be2-4637-add3-45659ab6fdb4',
  // Must match the redirect URI registered in PingOne for this application
  pingRedirectUri: 'http://localhost:4200',
  pingScopes: 'openid profile email user offline_access'
};
