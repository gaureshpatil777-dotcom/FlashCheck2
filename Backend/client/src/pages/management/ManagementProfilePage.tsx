import { ProfileSettingsPanel } from '../../components/common/ProfileSettingsPanel';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { MANAGEMENT_NAV_ITEMS, MANAGEMENT_PROFILE_ROUTE } from './managementNav';

export function ManagementProfilePage() {
  return (
    <WorkspaceLayout
      roleTitle="Smart Attendance"
      brandIcon="shield"
      navItems={MANAGEMENT_NAV_ITEMS}
      profileRoute={MANAGEMENT_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-headline-md text-on-surface">
          Administrator Profile
        </h1>
      }
    >
      <ProfileSettingsPanel />
    </WorkspaceLayout>
  );
}
