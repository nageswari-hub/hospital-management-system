import { Router } from 'express';
import { getDbStatus } from '../config/database.js';
import { authRouter } from './auth.routes.js';
import { dashboardRouter } from './dashboard.routes.js';
import { patientRouter } from './patient.routes.js';
import { appointmentRouter } from './appointment.routes.js';
import { clinicalRouter } from './clinical.routes.js';
import { wardRouter } from './ward.routes.js';
import { labRouter } from './lab.routes.js';
import { pharmacyRouter } from './pharmacy.routes.js';
import { billingRouter } from './billing.routes.js';
import { adminRouter } from './admin.routes.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    data: {
      service: 'MedCore HMS API',
      version: '1.0.0',
      environment: process.env.NODE_ENV ?? 'development',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database: getDbStatus(),
    },
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/patients', patientRouter);
apiRouter.use('/appointments', appointmentRouter);
apiRouter.use('/clinical', clinicalRouter);
apiRouter.use('/wards', wardRouter);
apiRouter.use('/lab', labRouter);
apiRouter.use('/pharmacy', pharmacyRouter);
apiRouter.use('/billing', billingRouter);
apiRouter.use('/admin', adminRouter);
