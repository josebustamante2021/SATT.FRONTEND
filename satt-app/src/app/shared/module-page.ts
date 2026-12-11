import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

export interface MetricCard {
  label: string;
  value: string;
  trend: string;
  tone?: 'primary' | 'success' | 'warning' | 'neutral' | 'info';
}

export interface ModuleRow {
  name: string;
  detail: string;
  status: string;
  tone?: 'warning' | 'success' | 'danger' | 'info' | 'neutral';
}

@Component({
  selector: 'app-module-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="module-page">
      <p class="module-page__subtitle">{{ subtitle }}</p>

      <div class="stats-grid">
        @for (card of cards; track card.label) {
          <article class="stat-card stat-card--{{ card.tone ?? 'neutral' }}">
            <div class="stat-card__header">
              <span>{{ card.label }}</span>
              <span class="trend">{{ card.trend }}</span>
            </div>
            <strong>{{ card.value }}</strong>
          </article>
        }
      </div>

      @if (rows.length > 0) {
        <div class="panel">
          <div class="panel__header">
            <h3>Resumen del proceso</h3>
            <button type="button">Ver detalle</button>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Detalle</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows; track row.name) {
                  <tr>
                    <td>{{ row.name }}</td>
                    <td>{{ row.detail }}</td>
                    <td>
                      <span class="pill pill--{{ row.tone ?? 'info' }}">{{ row.status }}</span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </section>
  `,
  styles: [
    `
      .module-page {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
      }
      .module-page__subtitle {
        margin: 0 0 .2rem;
        color: #53565a;
        font-size: 0.84rem;
        line-height: 1.5;
      }

      .stats-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(180px, 1fr));
        gap: 1rem;
      }

      .stat-card {
        background: #fff;
        border: 1px solid #e1e6e8;
        border-radius: 1.1rem;
        padding: 1.25rem;
        box-shadow: 0 10px 28px rgba(15, 86, 121, 0.06);
      }

      .stat-card__header {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        color: #6b7280;
        font-size: 0.8rem;
        margin-bottom: 0.8rem;
      }

      .stat-card strong {
        font-size: clamp(1.5rem, 2vw, 2rem);
        color: #53565A;
      }

      .trend {
        font-weight: 700;
      }

      .stat-card--primary .trend { color: #ff0a41; }
      .stat-card--success .trend { color: #005078; }
      .stat-card--warning .trend { color: #b41e3c; }
      .stat-card--neutral .trend { color: #53565a; }
      .stat-card--info .trend { color: #005078; }

      .panel {
        background: #fff;
        border: 1px solid #e1e6e8;
        border-radius: 1rem;
        padding: 1.25rem;
        box-shadow: 0 10px 28px rgba(15, 86, 121, 0.06);
      }

      .panel__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 1rem;
      }

      .panel__header h3 {
        margin: 0;
        font-size: 1.05rem;
        color: #53565A;
      }

      .panel__header button {
        border: 1px solid #e5e7eb;
        background: #f9fafb;
        color: #5A5F62;
        border-radius: 0.75rem;
        padding: 0.55rem 0.8rem;
        cursor: pointer;
      }

      .table-wrap {
        overflow-x: auto;
      }

      table {
        width: 100%;
        border-collapse: collapse;
      }

      th, td {
        padding: 0.9rem 0.75rem;
        border-bottom: 1px solid #f1f5f9;
        text-align: left;
        font-size: 0.84rem;
        line-height: 1.5;
      }

      th {
        color: #6b7280;
        font-size: 0.72rem;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .pill {
        display: inline-flex;
        padding: 0.38rem 0.6rem;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 700;
      }

      .pill--warning { background: #fff0f3; color: #b41e3c; }
      .pill--info { background: #eaf7fa; color: #005078; }
      .pill--success { background: #eaf7fa; color: #005078; }
      .pill--danger { background: #fff0f3; color: #b41e3c; }
      .pill--neutral { background: #f3f4f6; color: #5A5F62; }

      @media (max-width: 960px) {
        .stats-grid {
          grid-template-columns: 1fr;
        }
}
    `,
  ],
})
export class ModulePageComponent {
  @Input() title = 'Módulo';
  @Input() subtitle = 'Resumen del módulo';
  @Input() cards: MetricCard[] = [];
  @Input() rows: ModuleRow[] = [];
}
