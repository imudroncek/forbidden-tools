import { DateSpecificObject, getNextHoliday } from '../../../common/common';
import { Component } from 'preact';
import { NavigatorContext, NavigatorContextType } from '../../Navigator/Context/NavigatorContext';
import { NavigatorButton, NavigatorButtonSize } from '../../Navigator/Button/NavigatorButton';
import { MdReplay } from 'react-icons/md';
import './BackgroundSwitcher.css';

interface Props {
    background: DateSpecificObject;
    switchBackground: (background: DateSpecificObject) => void;
}

/** Keep the existing unobstructed background preview and holiday cycling action. */
export class BackgroundSwitcher extends Component<Props> {
    static contextType = NavigatorContext;
    declare context: NavigatorContextType;

    componentDidMount() {
        this.context.small?.current?.setChildren([<NavigatorButton size={NavigatorButtonSize.SMALL} label="Next background" onClick={this.forceNextHoliday}><MdReplay /></NavigatorButton>]);
        this.context.large?.current?.setChildren([<NavigatorButton size={NavigatorButtonSize.LARGE} label="Next background" onClick={this.forceNextHoliday}><MdReplay /></NavigatorButton>]);
    }

    componentWillUnmount() {
        this.context.small?.current?.removeChildren();
        this.context.large?.current?.removeChildren();
    }

    private forceNextHoliday = () => this.props.switchBackground(getNextHoliday(this.props.background));

    render() { return <div class="background-preview" aria-label="Background image" />; }
}
