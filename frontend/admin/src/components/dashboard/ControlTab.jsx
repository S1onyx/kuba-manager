import { useState } from 'react';
import { useDashboard } from '../../context/DashboardContext.jsx';
import { hasActiveMatch } from '../../utils/gameStatus.js';
import MatchPickerView from './control/MatchPickerView.jsx';
import ControlView from './control/ControlView.jsx';

export default function ControlTab() {
  const {
    scoreboard: { scoreboard }
  } = useDashboard();
  const [showPicker, setShowPicker] = useState(false);

  return hasActiveMatch(scoreboard) && !showPicker ? (
    <ControlView onChangeMatch={() => setShowPicker(true)} />
  ) : (
    <MatchPickerView onMatchStarted={() => setShowPicker(false)} />
  );
}
