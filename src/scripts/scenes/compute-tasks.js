export const tasks = {
  lightRuns: async (formations) => {
    const { isLineFormation } = await import('../show-tempo.js');
    return formations.map(isLineFormation);
  },
  bodyGeometry: (...args) => import('./catalog-3d/prepare.js').then((m) => m.bodyGeometry(...args)),
  pointGeometry: (...args) => import('./catalog-points.js').then((m) => m.pointGeometry(...args)),
  countdownPlan: (...args) => import('./gross/countdown.js').then((m) => m.countdownPlan(...args)),
  countdownFinale: (...args) => import('./gross/countdown.js').then((m) => m.countdownFinale(...args)),
  wreathModel: (n) => import('./gross/adventskranz.js').then((m) => m.wreathModel(n)),
  wreathStoryPlan: (n) => import('./gross/adventskranz.js').then((m) => m.wreathStoryPlan(n)),
  wreathFlat: (n) => import('./gross/adventskranz.js').then((m) => m.wreathFlat(n)),
  treeStarPlan: (n, end) => import('./schnee.js').then((m) => m.treeStarPlan(n, end)),
  phoenixModel: (n) => import('./gross/phoenix.js').then((m) => m.buildPhoenix(n)),
  danceModel: (n) => import('./gross/erster-tanz.js').then((m) => m.model(n)),
  spalierModel: (n) => import('./gross/spalier.js').then((m) => m.model(n)),
  pralinenModel: (n) => import('./gross/pralinen.js').then((m) => m.model(n)),
  customerLogos: (n) => import('./customer-logos.js').then((m) => m.customerLogos(n)),
};
