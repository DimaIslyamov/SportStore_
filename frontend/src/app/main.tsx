import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AuthProvider } from '../features/account/auth-provider'
import { CartProvider } from '../features/cart/cart-provider'
import { AppRoutes } from './routes'
import '../styles/index.css'
import '../styles/storefront.css'
import '../styles/account.css'
import '../styles/cart.css'
import '../styles/checkout.css'
import '../styles/orders.css'
import '../styles/manager.css'

const root = document.getElementById('root')

if (!root) {
  throw new Error('The SportStore app root is missing.')
}

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <AppRoutes />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
