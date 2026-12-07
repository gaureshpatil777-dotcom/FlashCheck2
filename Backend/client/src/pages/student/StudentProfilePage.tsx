import { ProfileSettingsPanel } from '../../components/common/ProfileSettingsPanel';
import { StudentShellLayout } from '../../layouts/StudentShellLayout';

export function StudentProfilePage() {
  return (
    <StudentShellLayout subtitle="Account & Profile">
      <ProfileSettingsPanel />
    </StudentShellLayout>
  );
}
