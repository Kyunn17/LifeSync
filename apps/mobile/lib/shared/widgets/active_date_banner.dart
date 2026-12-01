import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../../app/theme/app_colors.dart';
import '../../features/dashboard/providers/dashboard_provider.dart';

/// Shows a subtle banner whenever the user is viewing a date other than Today.
class ActiveDateBanner extends ConsumerWidget {
  const ActiveDateBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selectedDate = ref.watch(selectedDateProvider);
    final todayStr = DateFormat('yyyy-MM-dd').format(DateTime.now());
    if (selectedDate == todayStr) {
      return const SizedBox.shrink();
    }

    final parsed = DateTime.tryParse(selectedDate);
    final label = parsed != null
        ? DateFormat('EEE, d MMM yyyy', 'id_ID').format(parsed)
        : selectedDate;

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: AppColors.tertiaryFixed,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: AppColors.tertiary.withValues(alpha: 0.25),
        ),
      ),
      child: Row(
        children: [
          const Icon(
            Icons.event_note_rounded,
            size: 18,
            color: AppColors.tertiary,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'Menampilkan data: $label',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppColors.onTertiaryFixedVariant,
              ),
            ),
          ),
          TextButton(
            onPressed: () {
              ref.read(selectedDateProvider.notifier).state = todayStr;
            },
            style: TextButton.styleFrom(
              foregroundColor: AppColors.tertiary,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              minimumSize: const Size(0, 32),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
            child: const Text(
              'Hari Ini',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }
}
