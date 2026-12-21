import { Component, EventEmitter, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';

@Component({
  selector: 'facets-complimentary-banner',
  templateUrl: './complimentary-banner.component.html',
  styleUrls: ['./complimentary-banner.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class ComplimentaryBannerComponent {
  @Output() continueClicked = new EventEmitter<void>();
}
