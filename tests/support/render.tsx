import { CssBaseline, createTheme, ThemeProvider } from '@mui/material';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const theme = createTheme();
const mounted: Array<{ root: Root; container: HTMLElement }> = [];

export const render = (ui: ReactNode) => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  root.render(
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <LocalizationProvider dateAdapter={AdapterDayjs}>{ui}</LocalizationProvider>
    </ThemeProvider>,
  );
  mounted.push({ root, container });
};

export const cleanup = () => {
  for (const { root, container } of mounted.splice(0)) {
    root.unmount();
    container.remove();
  }
};
