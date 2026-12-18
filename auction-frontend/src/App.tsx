import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import AuctionApp from './auction/AuctionApp';
import { CataloguePage } from './catalogue/CataloguePage';
import { ClubPage } from './catalogue/ClubPage';
import { ItemPage } from './catalogue/ItemPage';
import { ProfilePage } from './profile/ProfilePage';
import { PurchasePage } from './profile/PurchasePage';
import { CharitiesPage } from './charities/CharitiesPage';
import { CharityPage } from './charities/CharityPage';
import { AboutPage } from './about/AboutPage';
import { SupportPage } from './support/SupportPage';
import { LivePage } from './live/LivePage';
import { ComingSoonPage } from './upcoming/ComingSoonPage';
import { NewListingPage } from './club/NewListingPage';
import { CheckoutPage } from './checkout/CheckoutPage';
import DashboardRoutes from "@/dashboard/DashboardRoutes.tsx";

/**
 * Root Application Component
 *
 * Defines the application routes:
 * - /                 home page: memorabilia catalogue
 * - /auction/:id      item page with its live auction
 * - /club/:slug       club page
 * - /listings/new     club creates a new auction
 * - /profile          account page of the logged in user
 * - /purchases/:id    details of a purchased item, with its certificate of authenticity
 * - /checkout/:id     winner confirms shipping and pays (Stripe), then /checkout/:id/success
 * - /reset-password   link sent by email, opens the reset password form
 * - /demo             live auction prototype from Sprint 0
 */
function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<CataloguePage />} />
        <Route path="/auction/:id" element={<ItemPage />} />
        <Route path="/club/:slug" element={<ClubPage />} />
        <Route path="/listings/new" element={<NewListingPage />} />
        <Route path="/live" element={<LivePage />} />
        <Route path="/coming-soon" element={<ComingSoonPage />} />
        <Route path="/charities" element={<CharitiesPage />} />
        <Route path="/charities/:id" element={<CharityPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/purchases/:id" element={<PurchasePage />} />
        <Route path="/checkout/:id" element={<CheckoutPage />} />
        <Route path="/checkout/:id/success" element={<CheckoutPage success />} />
        <Route path="/reset-password" element={<CataloguePage />} />
        <Route path="/demo" element={<AuctionApp />} />
        <Route path="/dashboard/*" element={<DashboardRoutes />} />
        <Route
          path="*"
          element={
            <main className="p-8">
              <p className="mb-3 font-bold">Page not found.</p>
              <Link className="text-link underline" to="/">Back to the catalogue</Link>
            </main>
          }
        />


      </Routes>
    </BrowserRouter>
  );
}

export default App;