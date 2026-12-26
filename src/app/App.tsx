import { lazy, Suspense } from 'react';
import { Card, CardHeader, FluentProvider, MessageBar, MessageBarBody, Spinner, Title2 } from '@fluentui/react-components';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { MenuPage } from '../pages/MenuPage';
import { OrderPage } from '../pages/OrderPage';
import { OrderHandoffPage } from '../pages/OrderHandoffPage';
import { lightTheme } from './theme';

const StaffPage = lazy(() => import('../pages/StaffPage').then(({ StaffPage: page }) => ({ default: page })));

function NotFoundPage() {
  return <FluentProvider theme={lightTheme}><Card className="not-found-card"><CardHeader header={<Title2>We couldn’t find that page</Title2>} /><MessageBar intent="info"><MessageBarBody>Use the menu navigation to continue browsing.</MessageBarBody></MessageBar></Card></FluentProvider>;
}

function AnimatedRoutes() {
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  return (
    <AnimatePresence mode="wait">
      <motion.div key={location.pathname} initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -8 }} transition={{ duration: reduceMotion ? 0 : 0.22, ease: 'easeOut' }}>
        <Routes location={location}>
          <Route element={<AppShell />}>
            <Route path="/" element={<MenuPage />} />
            <Route path="/order" element={<OrderPage />} />
            <Route path="/order-ready" element={<OrderHandoffPage />} />
            <Route path="/staff" element={<Suspense fallback={<Spinner label="Loading staff tools…" />}><StaffPage /></Suspense>} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export function App() {
  return <AnimatedRoutes />;
}
