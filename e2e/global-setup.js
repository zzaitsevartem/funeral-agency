const { execFileSync } = require('node:child_process');
const { assertE2EIsolation, e2eProject, e2eContainer } = require('./tests/catalog-fixture');

module.exports = () => {
  assertE2EIsolation();
  const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
  const container = JSON.parse(docker('inspect', e2eContainer('nginx')))[0];
  const port = new URL(process.env.E2E_BASE_URL || 'http://127.0.0.1:8081').port || '80';
  if (!container.NetworkSettings.Ports?.['80/tcp']?.some(binding => binding.HostIp === '127.0.0.1' && binding.HostPort === port)) {
    throw new Error(`E2E_BASE_URL must target the ${e2eProject()} nginx port`);
  }
};
