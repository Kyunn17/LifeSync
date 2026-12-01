import 'package:flutter/material.dart';
import '../../app/theme/app_colors.dart';

/// Maps raw exceptions/failures into user-friendly Indonesian recovery copy.
String friendlyErrorMessage(Object error) {
  final raw = error.toString().replaceAll('ServerFailure: ', '').replaceAll('AuthFailure: ', '').trim();
  final lower = raw.toLowerCase();

  if (lower.contains('socketexception') ||
      lower.contains('failed host lookup') ||
      lower.contains('connection error') ||
      lower.contains('network')) {
    return 'Koneksi internet terputus. Periksa jaringan Anda lalu coba lagi.';
  }
  if (lower.contains('timeout') || lower.contains('timed out')) {
    return 'Server membutuhkan waktu terlalu lama untuk merespons. Silakan coba lagi.';
  }
  if (lower.contains('401') || lower.contains('unauthorized') || lower.contains('sesi')) {
    return 'Sesi masuk Anda telah berakhir. Silakan masuk kembali.';
  }
  if (lower.contains('500') || lower.contains('502') || lower.contains('503')) {
    return 'Server sedang mengalami gangguan sementara. Silakan coba beberapa saat lagi.';
  }
  if (raw.isEmpty || lower.startsWith('instance of ')) {
    return 'Terjadi kendala saat memuat data. Silakan coba lagi.';
  }
  return raw;
}

class ErrorStateView extends StatelessWidget {
  final String title;
  final Object error;
  final VoidCallback onRetry;

  const ErrorStateView({
    super.key,
    this.title = 'Gagal Memuat Data',
    required this.error,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final message = friendlyErrorMessage(error);

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(24),
            boxShadow: AppColors.bentoShadow,
            border: Border.all(
              color: AppColors.error.withValues(alpha: 0.2),
            ),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: const BoxDecoration(
                  color: AppColors.errorContainer,
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.wifi_off_rounded,
                  size: 28,
                  color: AppColors.error,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                  color: AppColors.onSurface,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                message,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: AppColors.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 18),
              FilledButton.icon(
                onPressed: onRetry,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text(
                  'Coba Lagi',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
