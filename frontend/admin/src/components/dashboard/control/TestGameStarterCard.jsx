import { useTranslation } from 'react-i18next';
import PanelCard from '../../common/PanelCard.jsx';
import { useDashboard } from '../../../context/DashboardContext.jsx';

export default function TestGameStarterCard() {
  const { t } = useTranslation();
  const {
    scoreboard: { handleStartTestGame }
  } = useDashboard();

  return (
    <PanelCard title={t('control.testGame.cardTitle')} description={t('control.testGame.cardDescription')} compact>
      <button type="button" onClick={() => handleStartTestGame()}>
        {t('control.testGame.start')}
      </button>
    </PanelCard>
  );
}
