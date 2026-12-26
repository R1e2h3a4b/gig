import { useEffect, useState } from 'react';
import { Button, FluentProvider, Tab, TabList, Toolbar, Tooltip } from '@fluentui/react-components';
import { CartRegular, FoodRegular, WeatherMoonRegular, WeatherSunnyRegular } from '@fluentui/react-icons';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { business } from '../config/business';
import { CartProvider, useCart } from '../features/cart/CartProvider';
import { darkTheme, lightTheme } from '../app/theme';
import { StateSwitcher } from './StateSwitcher';

function initialMode(): 'light' | 'dark' {
  const stored = localStorage.getItem('app-theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function ShellContent() {
  const [mode, setMode] = useState<'light' | 'dark'>(initialMode);
  const location = useLocation();
  const navigate = useNavigate();
  const { count } = useCart();
  useEffect(() => {
    localStorage.setItem('app-theme', mode);
    document.documentElement.dataset.theme = mode;
  }, [mode]);

  return (
    <FluentProvider theme={mode === 'light' ? lightTheme : darkTheme} className="app-provider">
      <div className="app-frame">
        <header className="site-header">
          <Toolbar className="header-toolbar">
            <Link to="/" className="brand-lockup" aria-label={`${business.name} home`}>
              <span className="brand-mark"><FoodRegular /></span>
              <span><strong>{business.name}</strong><small>{business.tagline}</small></span>
            </Link>
            <div className="header-actions">
              <Button onClick={() => navigate('/order')} appearance="subtle" icon={<CartRegular />} className="header-cart">
                Your order <span className="cart-count">{count}</span>
              </Button>
              <Tooltip content={`Switch to ${mode === 'light' ? 'dark' : 'light'} theme`} relationship="label">
                <Button appearance="subtle" icon={mode === 'light' ? <WeatherMoonRegular /> : <WeatherSunnyRegular />} onClick={() => setMode(mode === 'light' ? 'dark' : 'light')} aria-label="Toggle color theme" />
              </Tooltip>
            </div>
          </Toolbar>
        </header>
        <nav className="site-nav" aria-label="Order navigation">
          <TabList selectedValue={location.pathname}>
            <Tab value="/" onClick={() => navigate('/')} icon={<FoodRegular />}>Menu</Tab>
            <Tab value="/order" onClick={() => navigate('/order')} icon={<CartRegular />}>Your order</Tab>
            <Tab value="/order-ready" onClick={() => navigate('/order-ready')} icon={<CartRegular />}>Order handoff</Tab>
          </TabList>
        </nav>
        <main className="page-content"><Outlet /></main>
        <footer className="site-footer">
          <span>{business.name} · Made with care in Lusaka</span>
          <span>Menu prices in ZMW · Public ordering, no sign-in · <Link to="/staff">Staff sign-in</Link></span>
        </footer>
      </div>
      <StateSwitcher />
    </FluentProvider>
  );
}

export function AppShell() {
  return <CartProvider><ShellContent /></CartProvider>;
}
