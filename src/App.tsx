import { Navigate, Route, Routes } from "react-router-dom";
import { SiteChrome } from "./components/SiteChrome";
import { INSTITUTIONS } from "./data/institutions";
import { ContentProvider, useSiteContent } from "./lib/contentContext";
import { AdminPage } from "./views/AdminPage";
import { HomePage } from "./views/HomePage";
import { InstitutionPage } from "./views/InstitutionPage";
import { MemberDetailPage } from "./views/MemberDetailPage";
import { NewsArticlePage } from "./views/NewsArticlePage";
import { NewsIndexPage } from "./views/NewsIndexPage";
import { SimplePage } from "./views/SimplePage";

function AppRoutes() {
  const { content, applyContent } = useSiteContent();

  return (
    <Routes>
      <Route
        path="/"
        element={
          <SiteChrome content={content}>
            <HomePage content={content} />
          </SiteChrome>
        }
      />
      <Route
        path="/news"
        element={
          <SiteChrome content={content}>
            <NewsIndexPage />
          </SiteChrome>
        }
      />
      <Route
        path="/news/:id"
        element={
          <SiteChrome content={content}>
            <NewsArticlePage />
          </SiteChrome>
        }
      />
      <Route
        path="/parliament/members/:id"
        element={
          <SiteChrome content={content}>
            <MemberDetailPage />
          </SiteChrome>
        }
      />
      {INSTITUTIONS.map((item) => (
        <Route
          key={item.path}
          path={item.path}
          element={
            <SiteChrome content={content}>
              <InstitutionPage institution={item} content={content} />
            </SiteChrome>
          }
        />
      ))}
      <Route
        path="/royal-household"
        element={<Navigate to="/peers-and-orders" replace />}
      />
      <Route
        path="/house-of-commons"
        element={<Navigate to="/parliament" replace />}
      />
      <Route
        path="/citizenship"
        element={
          <SiteChrome content={content}>
            <SimplePage
              title={content.pages.citizenship?.title || "Citizenship"}
              body={content.pages.citizenship?.body || ""}
            />
          </SiteChrome>
        }
      />
      <Route
        path="/about"
        element={
          <SiteChrome content={content}>
            <SimplePage
              title={content.pages.about?.title || "About the Empire"}
              body={content.pages.about?.body || ""}
            />
          </SiteChrome>
        }
      />
      <Route
        path="/contact"
        element={
          <SiteChrome content={content}>
            <SimplePage
              title={content.pages.contact?.title || "Contact"}
              body={content.pages.contact?.body || ""}
            />
          </SiteChrome>
        }
      />
      <Route
        path="/admin"
        element={
          <SiteChrome content={content}>
            <AdminPage content={content} onChange={applyContent} />
          </SiteChrome>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ContentProvider>
      <AppRoutes />
    </ContentProvider>
  );
}
