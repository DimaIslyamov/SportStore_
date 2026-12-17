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
import { MyOrdersPage } from '../features/orders/my-orders-page'
import { OrderDetailPage } from '../features/orders/order-detail-page'
import { PaymentPage } from '../features/payment/payment-page'
import { ManagerOrderDetail, ManagerOrders } from '../features/manager/manager-orders'
import { ManagerProductEditor } from '../features/manager/manager-product-editor'
import { ManagerProducts } from '../features/manager/manager-products'
import { ManagerReferences } from '../features/manager/manager-references'
import { ManagerDashboard, ManagerLayout } from '../features/manager/manager-ui'
import { NotFoundPage } from '../features/pages'
import { Layout } from './layout'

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
          <Route path="account/orders" element={<MyOrdersPage />} />
          <Route path="account/orders/:id" element={<OrderDetailPage />} />
        </Route>
        <Route element={<RequireAccount role="MANAGER" />}>
          <Route path="manager" element={<ManagerLayout />}>
            <Route index element={<ManagerDashboard />} />
            <Route path="categories" element={<ManagerReferences key="categories" kind="categories" />} />
            <Route path="brands" element={<ManagerReferences key="brands" kind="brands" />} />
            <Route path="products" element={<ManagerProducts />} />
            <Route path="products/new" element={<ManagerProductEditor />} />
            <Route path="products/edit/:slug" element={<ManagerProductEditor />} />
            <Route path="orders" element={<ManagerOrders />} />
            <Route path="orders/:id" element={<ManagerOrderDetail />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
