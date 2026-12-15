import { Route, Routes } from 'react-router'
import { HomePage, NotFoundPage, UpcomingPage } from '../features/pages'
import { Layout } from './layout'

const upcomingRoutes = [
  { path: 'catalog', title: 'Catalog' },
  { path: 'products/:slug', title: 'Product details' },
  { path: 'register', title: 'Create an account' },
  { path: 'login', title: 'Sign in' },
  { path: 'account', title: 'Account' },
  { path: 'account/addresses', title: 'Addresses' },
  { path: 'cart', title: 'Cart' },
  { path: 'checkout', title: 'Checkout' },
  { path: 'account/orders', title: 'Orders' },
  { path: 'account/orders/:id', title: 'Order details' },
  { path: 'account/orders/:id/payment', title: 'Payment' },
  { path: 'manager', title: 'Manager dashboard' },
  { path: 'manager/categories', title: 'Manage categories' },
  { path: 'manager/brands', title: 'Manage brands' },
  { path: 'manager/products', title: 'Manage products' },
  { path: 'manager/orders', title: 'Manage orders' },
  { path: 'manager/orders/:id', title: 'Manage order' },
]

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        {upcomingRoutes.map(({ path, title }) => (
          <Route key={path} path={path} element={<UpcomingPage title={title} />} />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
