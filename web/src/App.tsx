import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AppProvider } from './lib/app-context';
import { Discover } from './pages/Discover';
import { Inbox } from './pages/Inbox';
import { ItemDetail } from './pages/ItemDetail';
import { Landing } from './pages/Landing';
import { NotFound, ReportChooser } from './pages/Misc';
import { MyReports, NotificationsPage } from './pages/MyReports';
import { Recovered } from './pages/Recovered';
import { ReportForm } from './pages/ReportForm';
import { Review, Verify } from './pages/Verify';
import { SignIn } from './pages/SignIn';
import { Desk } from './pages/Desk';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Landing />} />
            <Route path="discover" element={<Discover />} />
            <Route path="report" element={<ReportChooser />} />
            <Route path="report/:type" element={<ReportForm />} />
            <Route path="items/:id" element={<ItemDetail />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="my-reports" element={<MyReports />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="verify/:id" element={<Verify />} />
            <Route path="review/:id" element={<Review />} />
            <Route path="recovered/:id" element={<Recovered />} />
            <Route path="signin" element={<SignIn />} />
            <Route path="desk" element={<Desk />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
