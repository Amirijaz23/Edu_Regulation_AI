from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    LoginView, RegisterView, MeView, ProfileView, PasswordResetRequestView,
    PasswordResetVerifyView, PasswordResetCompleteView, PasswordResetConfirmView,
    AskView, AskStreamView, HistoryView,
    ConversationViewSet, AdminStatsView, AdminConversationListView,
    AdminConversationExportView, AdminUserViewSet,
    AdminManagementView, KnowledgeViewSet, HealthView,
)

router = DefaultRouter()
router.register("conversations", ConversationViewSet, basename="conversations")
router.register("admin/users", AdminUserViewSet, basename="admin-users")
router.register("admin/knowledge", KnowledgeViewSet, basename="admin-knowledge")

urlpatterns = [
    path("health/", HealthView.as_view()),
    path("auth/login/", LoginView.as_view()),
    path("auth/register/", RegisterView.as_view()),
    path("auth/refresh/", TokenRefreshView.as_view()),
    path("auth/me/", MeView.as_view()),
    path("auth/profile/", ProfileView.as_view()),
    path("auth/password-reset/", PasswordResetRequestView.as_view()),
    path("auth/password-reset/verify/", PasswordResetVerifyView.as_view()),
    path("auth/password-reset/complete/", PasswordResetCompleteView.as_view()),
    path(
        "auth/password-reset/<str:uidb64>/<str:token>/",
        PasswordResetConfirmView.as_view(),
    ),
    path("chat/", AskView.as_view()),
    path("chat/stream/", AskStreamView.as_view()),
    path("history/", HistoryView.as_view()),
    path("admin/stats/", AdminStatsView.as_view()),
    path("admin/conversations/", AdminConversationListView.as_view()),
    path("admin/conversations/export/", AdminConversationExportView.as_view()),
    path("admin/administrators/", AdminManagementView.as_view()),
    path(
        "admin/administrators/<int:user_id>/",
        AdminManagementView.as_view(),
    ),
    path("", include(router.urls)),
]
