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
import { ChatPage } from "./views/ChatPage";
import { LoginPage } from "./views/LoginPage";
import { ProclamationPage } from "./views/ProclamationPage";
import { ChangelogPage } from "./views/ChangelogPage";
import { CitizenshipPage } from "./views/CitizenshipPage";
import { RegisterPage } from "./views/RegisterPage";
import { SimplePage } from "./views/SimplePage";
import { VoteDetailPage } from "./views/VoteDetailPage";
import { VotesPage } from "./views/VotesPage";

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
        path="/proclamation"
        element={
          <SiteChrome content={content}>
            <ProclamationPage content={content} />
          </SiteChrome>
        }
      />
      <Route
        path="/register"
        element={
          <SiteChrome content={content}>
            <RegisterPage />
          </SiteChrome>
        }
      />
      <Route
        path="/login"
        element={
          <SiteChrome content={content}>
            <LoginPage />
          </SiteChrome>
        }
      />
      <Route
        path="/chat"
        element={
          <SiteChrome content={content}>
            <ChatPage />
          </SiteChrome>
        }
      />
      <Route
        path="/votes"
        element={
          <SiteChrome content={content}>
            <VotesPage />
          </SiteChrome>
        }
      />
      <Route
        path="/votes/:id"
        element={
          <SiteChrome content={content}>
            <VoteDetailPage />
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
            <CitizenshipPage
              title={content.pages.citizenship?.title || "Citizenship"}
              body={
                content.pages.citizenship?.body ||
                "Apply for Dominion citizenship. An administrator reviews each application; approved citizens may vote on referenda and use the Imperial chat."
              }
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
        path="/changelog"
        element={
          <SiteChrome content={content}>
            <ChangelogPage />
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
