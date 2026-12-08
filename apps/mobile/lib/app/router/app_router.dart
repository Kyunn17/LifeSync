import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/auth/presentation/forgot_password_screen.dart';
import '../../features/auth/presentation/login_screen.dart';
import '../../features/auth/presentation/register_screen.dart';
import '../../features/auth/presentation/verify_otp_screen.dart';
import '../../features/auth/providers/auth_provider.dart';
import '../../features/dashboard/presentation/dashboard_screen.dart';
import '../../features/insights/presentation/insights_screen.dart';
import '../../features/navigation/main_navigation_shell.dart';
import '../../features/planner/presentation/planner_screen.dart';
import '../../features/profile/presentation/profile_screen.dart';
import '../../features/nutrition/presentation/calorie_tracker_screen.dart';
import '../../features/onboarding/presentation/onboarding_screen.dart';
import '../../features/wellness/presentation/pushup_counter_screen.dart';
import '../../features/wellness/presentation/wellness_screen.dart';

final _rootNavigatorKey = GlobalKey<NavigatorState>();
final _shellNavigatorDashboard = GlobalKey<NavigatorState>();
final _shellNavigatorPlanner = GlobalKey<NavigatorState>();
final _shellNavigatorWellness = GlobalKey<NavigatorState>();
final _shellNavigatorInsights = GlobalKey<NavigatorState>();
final _shellNavigatorProfile = GlobalKey<NavigatorState>();

class _RouterRefreshNotifier extends ChangeNotifier {
  void refresh() => notifyListeners();
}

final appRouterProvider = Provider<GoRouter>((ref) {
  final refreshNotifier = _RouterRefreshNotifier();
  ref.listen<AuthState>(authStateProvider, (previous, next) {
    final statusChanged = previous?.status != next.status;
    final onboardingChanged =
        previous?.user?.profile?.onboardingCompleted !=
        next.user?.profile?.onboardingCompleted;
    if (statusChanged || onboardingChanged) {
      refreshNotifier.refresh();
    }
  });
  ref.onDispose(refreshNotifier.dispose);

  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/dashboard',
    refreshListenable: refreshNotifier,
    redirect: (context, state) {
      final authState = ref.read(authStateProvider);
      final status = authState.status;
      final path = state.uri.path;

      final isAuthRoute = path == '/login' ||
          path == '/register' ||
          path == '/verify-otp' ||
          path == '/forgot-password';

      if (status == AuthStatus.initial) {
        return null;
      }

      if (status == AuthStatus.unauthenticated) {
        if (!isAuthRoute) return '/login';
        return null;
      }

      if (status == AuthStatus.unverified) {
        if (path != '/verify-otp') return '/verify-otp';
        return null;
      }

      if (status == AuthStatus.authenticated) {
        final needsOnboarding =
            authState.user?.profile != null &&
            !authState.user!.profile!.onboardingCompleted;
        if (needsOnboarding && path != '/onboarding') {
          return '/onboarding';
        }
        if (isAuthRoute) {
          return needsOnboarding ? '/onboarding' : '/dashboard';
        }
        return null;
      }

      return null;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: '/register',
        builder: (context, state) => const RegisterScreen(),
      ),
      GoRoute(
        path: '/verify-otp',
        builder: (context, state) => const VerifyOtpScreen(),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (context, state) => ForgotPasswordScreen(
          initialEmail: state.extra as String?,
        ),
      ),
      GoRoute(
        path: '/onboarding',
        builder: (context, state) => const OnboardingScreen(),
      ),
      GoRoute(
        path: '/pushup-counter',
        builder: (context, state) => const PushupCounterScreen(),
      ),
      GoRoute(
        path: '/calorie-tracker',
        builder: (context, state) => const CalorieTrackerScreen(),
      ),

      // Main Navigation Shell with 5 branches
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return MainNavigationShell(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            navigatorKey: _shellNavigatorDashboard,
            routes: [
              GoRoute(
                path: '/dashboard',
                builder: (context, state) => const DashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            navigatorKey: _shellNavigatorPlanner,
            routes: [
              GoRoute(
                path: '/planner',
                builder: (context, state) => const PlannerScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            navigatorKey: _shellNavigatorWellness,
            routes: [
              GoRoute(
                path: '/wellness',
                builder: (context, state) => const WellnessScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            navigatorKey: _shellNavigatorInsights,
            routes: [
              GoRoute(
                path: '/insights',
                builder: (context, state) => const InsightsScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            navigatorKey: _shellNavigatorProfile,
            routes: [
              GoRoute(
                path: '/profile',
                builder: (context, state) => const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),
    ],
  );
});

