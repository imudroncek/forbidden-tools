import { Component } from 'preact';
import './Home.css';
import { RuneCircle } from '../ProgressOverlay/RuneCircle';

interface Props {
  message: string;
}

export class Home extends Component<Props> {
  constructor(props: Props) {
    super(props);
  }

  render() {
    return (
      <div class={"home background-blur rakkas-regular"}>
        <div class="home-fog" aria-hidden="true">
          <div class="home-fog-layer" />
          <div class="home-fog-layer home-fog-layer-secondary" />
        </div>
        <div class="home-rune" aria-hidden="true"><RuneCircle /></div>
        <div class={"title"}>
          <div class={"date-agnostic"}>
              <p>Forbidden</p>
              <p>Tools</p>
          </div>
          <div class={"date-specific"}>
            <p>{this.props.message}</p>
          </div>
        </div>
      </div>
    )
  }
}