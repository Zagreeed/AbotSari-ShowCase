import { copy } from '@/i18n/copy';
import { Text } from '@/components/ui/app-text';
import { forwardRef, type ReactNode, useState } from 'react';
import { TextInput, type TextInputProps, View } from 'react-native';
import { theme } from '@/theme/tokens';
import type { AuthActor } from '@/features/auth/auth-types';
import { WarningCircle } from 'phosphor-react-native';
type FormFieldProps = TextInputProps & {
  label: string;
  error?: string;
  /** The danger border without a message of its own (a form-level notice explains it). */
  invalid?: boolean;
  helper?: string;
  rightAccessory?: ReactNode;
  leftAccessory?: ReactNode;
  actor?: AuthActor;
  variant?: 'default' | 'parcel';
  required?: boolean;
};
export const FormField = forwardRef<TextInput, FormFieldProps>(
  (
    {
      label,
      error,
      invalid = false,
      helper,
      rightAccessory,
      leftAccessory,
      actor = 'shopper',
      onBlur,
      onFocus,
      variant = 'default',
      required = false,
      ...props
    },
    ref,
  ) => {
    const [focused, setFocused] = useState(false);
    const accent =
      actor === 'store-owner'
        ? theme.color.action.owner
        : theme.color.action.shopper;
    const border =
      error || invalid
        ? 'border-danger-foreground'
        : focused
          ? actor === 'store-owner'
            ? 'border-action-owner'
            : 'border-action-shopper'
          : 'border-ink-secondary';
    return (
      <View className="gap-2">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Text className="text-ink-primary type-label">{label}</Text>
          {required && (
            <Text className="text-caption text-ink-secondary">Required</Text>
          )}
        </View>
        <View
          className={[
            'min-h-target flex-row rounded-control border bg-surface',
            variant === 'parcel' && props.multiline
              ? 'items-start'
              : 'items-center',
            border,
          ].join(' ')}
        >
          {leftAccessory ? (
            <View
              className={
                variant === 'parcel' && props.multiline ? 'pl-3 pt-3' : 'pl-3'
              }
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {leftAccessory}
            </View>
          ) : null}
          <TextInput
            {...props}
            ref={ref}
            accessibilityLabel={copy(props.accessibilityLabel ?? label)}
            accessibilityHint={
              error
                ? copy(error)
                : props.accessibilityHint
                  ? copy(props.accessibilityHint)
                  : helper
                    ? copy(helper)
                    : required
                      ? copy('Required')
                      : undefined
            }
            placeholder={
              props.placeholder ? copy(props.placeholder) : undefined
            }
            placeholderTextColor={theme.color.text.secondary}
            underlineColorAndroid="transparent"
            selectionColor={accent}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            textAlignVertical={
              variant === 'parcel' && props.multiline
                ? 'top'
                : props.textAlignVertical
            }
            className={`min-w-0 flex-1 px-3 text-ink-primary type-body-shopper ${variant === 'parcel' ? (props.multiline ? 'max-h-multiline-max min-h-multiline-min py-3' : 'min-h-target py-3 align-middle') : 'min-h-target py-2 align-middle'}`}
          />
          {rightAccessory}
        </View>
        {error ? (
          <View className="flex-row items-start gap-2">
            {variant === 'parcel' && (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <WarningCircle
                  size={theme.icon.medium}
                  color={theme.color.status.danger.foreground}
                />
              </View>
            )}
            <Text
              accessibilityLiveRegion="polite"
              className="flex-1 text-danger-foreground type-caption"
            >
              {error}
            </Text>
          </View>
        ) : helper ? (
          <Text className="text-ink-secondary type-caption">{helper}</Text>
        ) : null}
      </View>
    );
  },
);
FormField.displayName = 'FormField';
