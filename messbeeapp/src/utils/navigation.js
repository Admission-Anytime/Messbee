import { CommonActions } from '@react-navigation/native';

/**
 * Reset the root navigator stack to a single route so hardware Back cannot
 * return to previous authenticated or auth/onboarding screens.
 */
export const resetRootTo = (navigation, routeName, params) => {
  let rootNav = navigation;
  while (rootNav?.getParent?.()) {
    rootNav = rootNav.getParent();
  }
  rootNav.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [params ? { name: routeName, params } : { name: routeName }],
    })
  );
};
