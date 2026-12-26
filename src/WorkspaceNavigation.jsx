import React from 'react';
import { FileText, LayoutDashboard, Package, ShieldAlert, Sunrise } from 'lucide-react';
import { lotWorkspaces } from './lotWorkspaces.js';

export default function WorkspaceNavigation({ current, onNavigate, t = (value) => value }) {
  return <nav className="workspace-navigation" aria-label={t('Navigation principale')}>
    {[
      ['dashboard', '#', LayoutDashboard, 'Tableau de bord'],
      ...Object.entries(lotWorkspaces).map(([key, workspace]) => [key, workspace.href, workspace.defects ? ShieldAlert : Package, workspace.label]),
      ['reports', '#reports', FileText, 'Rapports d’anomalie'],
      ['qoc-reports', '#qoc-reports', FileText, 'Rapports QOC'],
      ['morning', '#morning', Sunrise, 'Tournée Matinale'],
    ].map(([key, href, Icon, label]) => <a key={key} href={href} aria-current={current === key ? 'page' : undefined} onClick={onNavigate}>
      <Icon size={17} />{t(label)}
    </a>)}
  </nav>;
}
