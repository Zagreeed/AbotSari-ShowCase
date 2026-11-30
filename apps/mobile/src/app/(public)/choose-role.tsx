import { useRouter } from 'expo-router';
import { ChooseRoleScreen } from '@/features/welcome/screens/choose-role-screen';
export default function ChooseRoleRoute() {
  const router = useRouter();
  return (
    <ChooseRoleScreen
      onChoose={(actor) =>
        router.push({ pathname: '/sign-in/[actor]', params: { actor } })
      }
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
