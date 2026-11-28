// Web A's IconWithSpinner animates through Transition, which reads the animation level from the
// global store; the feed's round button never loads, so it is the plain icon.
import type { IconName } from '../../types/icons';

import Icon from './Icon';

const IconWithSpinner = ({ iconName }: { iconName: IconName; isLoading?: boolean }) => <Icon name={iconName} />;

export default IconWithSpinner;
