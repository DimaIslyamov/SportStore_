import { Route, Routes } from 'react-router'
import { AddressesPage } from '../features/account/addresses-page'
import { LoginPage, RegisterPage } from '../features/account/auth-pages'
import { RequireAccount } from '../features/account/guards'
import { AccountPage } from '../features/account/profile-page'
import { CartPage } from '../features/cart/cart-page'
import { CatalogPage } from '../features/catalog/catalog-page'
import { HomePage } from '../features/catalog/home'
import { ProductDetailPage } from '../features/catalog/product-page'
import { CheckoutPage } from '../features/checkout/checkout-page'
import { PaymentPage } from '../features/payment/payment-page'
import { NotFoundPage, UpcomingPage } from '../features/pages'
import { Layout } from './layout'

const customerRoutes = [
  { path: 'account/orders', title: 'Orders' },
  { path: 'account/orders/:id', title: 'Order details' },
]

const managerRoutes = [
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
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="products/:slug" element={<ProductDetailPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route element={<RequireAccount />}>
          <Route path="account" element={<AccountPage />} />
        </Route>
        <Route element={<RequireAccount role="CUSTOMER" />}>
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="orders/:orderId/payment" element={<PaymentPage />} />
          <Route path="account/orders/:orderId/payment" element={<PaymentPage />} />
          <Route path="account/addresses" element={<AddressesPage />} />
          {customerRoutes.map(({ path, title }) => (
            <Route key={path} path={path} element={<UpcomingPage title={title} />} />
          ))}
        </Route>
        <Route element={<RequireAccount role="MANAGER" />}>
          {managerRoutes.map(({ path, title }) => (
            <Route key={path} path={path} element={<UpcomingPage title={title} />} />
          ))}
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
