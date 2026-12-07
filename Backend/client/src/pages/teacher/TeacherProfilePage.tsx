import { ProfileSettingsPanel } from '../../components/common/ProfileSettingsPanel';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { TEACHER_NAV_ITEMS, TEACHER_PROFILE_ROUTE } from './teacherNav';

export function TeacherProfilePage() {
  return (
    <WorkspaceLayout
      roleTitle="Faculty Workspace"
      navItems={TEACHER_NAV_ITEMS}
      profileRoute={TEACHER_PROFILE_ROUTE}
      headerTitle={<h1 className="font-headline-md text-headline-md text-on-surface">Faculty Profile</h1>}
    >
      <ProfileSettingsPanel />
    </WorkspaceLayout>
  );
}
