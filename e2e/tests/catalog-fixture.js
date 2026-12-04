const { execFileSync } = require('node:child_process');

function e2eProject() {
  const project = process.env.E2E_COMPOSE_PROJECT || 'favorit-e2e';
  if (!/^favorit-e2e(?:-[a-z0-9][a-z0-9-]{0,40})?$/.test(project)) {
    throw new Error('Invalid E2E_COMPOSE_PROJECT');
  }
  return project;
}

function e2eContainer(service) {
  const project = e2eProject();
  const ids = execFileSync('docker', ['ps', '-q', '--filter', `label=com.docker.compose.project=${project}`,
    '--filter', `label=com.docker.compose.service=${service}`], { encoding: 'utf8' }).trim().split(/\s+/);
  if (ids.length !== 1 || !/^[a-f0-9]{12,64}$/.test(ids[0])) throw new Error(`Expected one ${project} ${service} container`);
  return ids[0];
}

function fixtureSql(id) {
  const filter = id ? "AND c.slug = 'e2e-" + id + "'" : '';
  return `
    BEGIN;
    CREATE TEMP TABLE trial_categories AS
      SELECT c.id, substr(c.slug, 5) AS suffix
      FROM "Category" c
      WHERE c."parentId" IS NULL
        AND c.slug ~ '^e2e-[0-9]{13}-[a-z0-9]{6}$'
        AND c.path = '/catalog/' || c.slug || '/'
        AND c.name = 'E2E категория ' || substr(c.slug, 5)
        ${filter};

    CREATE TEMP TABLE trial_products AS
      SELECT p.id
      FROM "Product" p
      JOIN trial_categories c ON p."categoryId" = c.id
      WHERE p.sku = 'E2E-' || c.suffix
        AND p.slug = 'e2e-product-' || c.suffix
        AND p.name = 'E2E товар ' || c.suffix
        AND p.path = '/catalog/e2e-' || c.suffix || '/' || p.slug || '/'
        AND NOT EXISTS (SELECT 1 FROM "Variant" v WHERE v."productId" = p.id)
        AND NOT EXISTS (SELECT 1 FROM "OrderLine" l WHERE l."productId" = p.id);

    DELETE FROM "Product" p USING trial_products t WHERE p.id = t.id;
    DELETE FROM "Category" c USING trial_categories t
      WHERE c.id = t.id
        AND NOT EXISTS (SELECT 1 FROM "Product" p WHERE p."categoryId" = c.id)
        AND NOT EXISTS (SELECT 1 FROM "Category" child WHERE child."parentId" = c.id);
    COMMIT;
  `;
}

function assertE2EIsolation() {
  const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
  const project = e2eProject();
  const mounts = [
    ['db', '/var/lib/postgresql/data', 'postgres_data'],
    ['redis', '/data', 'redis_data'],
    ['backend', '/app/uploads', 'uploads_data'],
  ];
  for (const [service, destination, volume] of mounts) {
    const container = JSON.parse(docker('inspect', e2eContainer(service)))[0];
    const mount = container.Mounts.find(item => item.Destination === destination);
    const name = `${project}_${volume}`;
    if (!mount || mount.Type !== 'volume' || mount.Name !== name) throw new Error(`Unsafe ${service} volume`);
    const details = JSON.parse(docker('volume', 'inspect', name))[0];
    if (details.Labels?.['com.docker.compose.project'] !== project ||
        details.Labels?.['com.docker.compose.volume'] !== volume) throw new Error(`Unsafe volume labels: ${volume}`);
    const users = docker('ps', '-aq', '--filter', `volume=${name}`).split(/\s+/).filter(Boolean);
    for (const id of users) {
      const user = JSON.parse(docker('inspect', id))[0];
      if (user.Config.Labels?.['com.docker.compose.project'] !== project) throw new Error(`Volume shared outside ${project}: ${volume}`);
    }
  }
}

function fixtureDatabase(sql) {
  assertE2EIsolation();
  return execFileSync('docker', ['exec', '-i', e2eContainer('db'), 'psql',
    '-X', '-A', '-t', '-U', 'favorit', '-d', 'favorit', '-v', 'ON_ERROR_STOP=1',
  ], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

function removeCatalogFixture(id) {
  if (!/^[0-9]{13}-[a-z0-9]{6}$/.test(id)) throw new Error('Invalid catalog fixture ID');
  fixtureDatabase(fixtureSql(id));
}

module.exports = { e2eProject, e2eContainer, assertE2EIsolation, removeCatalogFixture, fixtureSql, fixtureDatabase };
