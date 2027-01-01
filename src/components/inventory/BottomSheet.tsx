import React from 'react';
import { AppSheet } from '../ui';

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Pinned below the scroll area (primary action). */
  footer?: React.ReactNode;
};

/** Unified animated bottom sheet (fading backdrop, spring slide, swipe-to-dismiss). */
const BottomSheet = ({ visible, onClose, title, subtitle, children, footer }: Props) => (
  <AppSheet
    visible={visible}
    onClose={onClose}
    title={title}
    subtitle={subtitle}
    showClose
    footer={footer}
    maxBodyHeight={520}
    avoidKeyboard
  >
    {children}
  </AppSheet>
);

export default BottomSheet;
