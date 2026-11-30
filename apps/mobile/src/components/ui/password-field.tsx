import { Eye, EyeSlash, LockKey } from 'phosphor-react-native';
import { forwardRef, useState } from 'react';
import { Pressable, TextInput, type TextInputProps } from 'react-native';
import { theme } from '@/theme/tokens';
import type { AuthActor } from '@/features/auth/auth-types';
import { FormField } from './form-field';
type PasswordFieldProps = Omit<TextInputProps, 'secureTextEntry'> & {
  label: string;
  error?: string;
  invalid?: boolean;
  helper?: string;
  actor?: AuthActor;
};
export const PasswordField = forwardRef<TextInput, PasswordFieldProps>(
  ({ label, ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const Icon = visible ? EyeSlash : Eye;
    return (
      <FormField
        {...props}
        ref={ref}
        label={label}
        secureTextEntry={!visible}
        leftAccessory={
          <LockKey
            color={theme.color.text.secondary}
            size={theme.icon.medium}
          />
        }
        rightAccessory={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              (visible ? 'Hide ' : 'Show ') + label.toLowerCase()
            }
            accessibilityState={{ expanded: visible }}
            onPress={() => setVisible((v) => !v)}
            className="h-target w-target items-center justify-center active:opacity-70"
          >
            <Icon color={theme.color.text.secondary} size={theme.icon.medium} />
          </Pressable>
        }
      />
    );
  },
);
PasswordField.displayName = 'PasswordField';
