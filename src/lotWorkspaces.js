import { lotSource, lotDefectSource, ipqcSource, qocSource } from './lotInspections.js';

export const lotWorkspaces = {
  lot: { label: 'LOT FQC', title: 'Contrôle des lots FQC', source: lotSource, href: '#lot', reportsHref: '#reports', reportKey: 'reports', defects: false },
  defect: { label: 'LOT REBUT', title: 'Contrôle des lots rebut', source: lotDefectSource, href: '#defect', defects: true },
  ipqc: { label: 'IPQC', title: 'Contrôle IPQC', source: ipqcSource, href: '#ipqc', defects: true },
  qoc: { label: 'QOC', title: 'Contrôle QOC', source: qocSource, href: '#qoc', reportsHref: '#qoc-reports', reportKey: 'qoc-reports', defects: false },
};

export function lotWorkspaceRoute(hash) {
  for (const [variant, workspace] of Object.entries(lotWorkspaces)) {
    if (hash === workspace.href || hash === workspace.reportsHref) {
      return { variant, workspace, view: hash === workspace.reportsHref ? 'reports' : 'lot' };
    }
  }
  return null;
}
